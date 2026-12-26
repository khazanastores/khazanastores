/**
 * Marketing Contacts and CSV Import Wizard Controller
 * Path: js/contacts.js
 * Connect CRM & Marketing Portal
 */
(function () {
  'use strict';

  // Auth Guard
  if (typeof API !== 'undefined') API.requireAuth();

  document.addEventListener('DOMContentLoaded', function () {
    // State management
    var currentPage = 1;
    var limit = 50;
    var totalPages = 1;
    var activeSearch = '';
    var activeSource = 'all';
    var activeStatus = 'all';

    // CSV Import State
    var csvHeaders = [];
    var csvRows = [];
    var currentStep = 1;
    var validContacts = [];
    var invalidContactsCount = 0;

    // Toast Notification helper
    function showToast(message) {
      var existing = document.querySelector('.save-toast');
      if (existing) existing.remove();

      var toast = document.createElement('div');
      toast.className = 'save-toast';
      toast.innerHTML = '<i class="fas fa-check-circle lime-check"></i> ' + message;
      document.body.appendChild(toast);

      setTimeout(function () {
        toast.classList.add('toast-exit');
        setTimeout(function () { toast.remove(); }, 300);
      }, 3500);
    }

    // A. FETCH & RENDER CONTACTS LIST
    async function loadContacts(page) {
      if (page) currentPage = page;
      var tbody = document.getElementById('contactsTableBody');
      if (!tbody) return;

      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="loading-state">
            <i class="fas fa-circle-notch fa-spin"></i> Fetching contact database...
          </td>
        </tr>
      `;

      try {
        const res = await API.contacts.list({
          page: currentPage,
          limit: limit,
          search: activeSearch,
          source: activeSource,
          status: activeStatus
        });

        if (!res || !res.ok) {
          tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:30px; color:var(--dash-text-secondary);">${res?.data?.error || 'Failed to fetch contacts.'}</td></tr>`;
          return;
        }

        const data = res.data;
        const allContacts = data.contacts || [];

        // Counters
        const total = data.pagination?.total || 0;
        document.getElementById('totalLeadsCount').textContent = total;

        let subCount = 0;
        let unsubCount = 0;
        allContacts.forEach(function (c) {
          if ((c.status || '').toLowerCase() === 'subscribed') subCount++;
          else unsubCount++;
        });

        document.getElementById('activeLeadsCount').textContent = subCount;
        document.getElementById('optOutLeadsCount').textContent = unsubCount;

        if (allContacts.length === 0) {
          tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:40px; color:var(--dash-text-secondary);"><i class="fas fa-address-book" style="font-size:24px; margin-bottom:8px; display:block; opacity:0.5;"></i> No contacts matching filters found.</td></tr>`;
          document.getElementById('paginationInfo').textContent = 'Showing 0 of 0 contacts';
          document.getElementById('prevPageBtn').disabled = true;
          document.getElementById('nextPageBtn').disabled = true;
          return;
        }

        // Populate Table
        var html = '';
        allContacts.forEach(function (c) {
          var name = c.name || '—';
          var email = c.email || '—';
          var phone = c.phone || '—';
          var source = c.source || 'Manual Import';
          var status = c.status || 'Subscribed';
          var createdAt = c.created_at ? new Date(c.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

          var statusClass = status.toLowerCase() === 'subscribed' ? 'subscribed' : 'unsubscribed';
          var toggleIcon = status.toLowerCase() === 'subscribed' ? 'fa-bell-slash' : 'fa-bell';
          var toggleTooltip = status.toLowerCase() === 'subscribed' ? 'Unsubscribe contact' : 'Subscribe contact';

          html += `
            <tr>
              <td><strong>${escapeHtml(name)}</strong></td>
              <td><a href="mailto:${escapeHtml(email)}" style="color:var(--dash-black); text-decoration:none;">${escapeHtml(email)}</a></td>
              <td>${escapeHtml(phone)}</td>
              <td><span style="font-size:12px; color:var(--dash-text-secondary); font-weight:500;">${escapeHtml(source)}</span></td>
              <td><span class="status-pill ${statusClass}">${status}</span></td>
              <td style="color:var(--dash-text-secondary); font-size:12px;">${createdAt}</td>
              <td>
                <div class="action-btn-row">
                  <button class="icon-btn toggle-status" data-id="${c.id}" data-status="${status}" title="${toggleTooltip}">
                    <i class="fas ${toggleIcon}"></i>
                  </button>
                  <button class="icon-btn delete delete-btn" data-id="${c.id}" title="Delete contact">
                    <i class="fas fa-trash-can"></i>
                  </button>
                </div>
              </td>
            </tr>
          `;
        });
        tbody.innerHTML = html;

        // Pagination details
        var pag = data.pagination;
        totalPages = pag?.pages || 1;
        var start = pag.total === 0 ? 0 : (pag.page - 1) * pag.limit + 1;
        var end = Math.min(pag.page * pag.limit, pag.total);
        document.getElementById('paginationInfo').textContent = `Showing ${start}-${end} of ${pag.total} contacts`;
        
        document.getElementById('prevPageBtn').disabled = pag.page <= 1;
        document.getElementById('nextPageBtn').disabled = pag.page >= totalPages;

        attachActionListeners();

      } catch (err) {
        console.error(err);
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:30px; color:#ef4444;">Connection error. Could not reach server API.</td></tr>`;
      }
    }

    function attachActionListeners() {
      // Toggle subscription status
      document.querySelectorAll('.toggle-status').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var id = this.getAttribute('data-id');
          var current = this.getAttribute('data-status');
          var targetStatus = current === 'Subscribed' ? 'Unsubscribed' : 'Subscribed';

          try {
            const res = await API.contacts.toggleStatus(id, targetStatus);
            if (res && res.ok) {
              showToast(`Contact marked as ${targetStatus}`);
              loadContacts();
            } else {
              showToast(`Error: ${res?.data?.error || 'Failed to update'}`);
            }
          } catch (err) {
            showToast('Failed to connect to API.');
          }
        });
      });

      // Delete contact
      document.querySelectorAll('.delete-btn').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var id = this.getAttribute('data-id');
          if (confirm('Are you sure you want to permanently delete this contact from the database?')) {
            try {
              const res = await API.contacts.delete(id);
              if (res && res.ok) {
                showToast('Contact deleted successfully');
                loadContacts();
              } else {
                showToast(`Error: ${res?.data?.error || 'Failed to delete'}`);
              }
            } catch (err) {
              showToast('Failed to delete contact.');
            }
          }
        });
      });
    }

    // Debounced Search Inputs
    var searchTimer;
    var searchInput = document.getElementById('contactSearch');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          activeSearch = searchInput.value;
          currentPage = 1;
          loadContacts();
        }, 300);
      });
    }

    var filterSource = document.getElementById('filterSource');
    if (filterSource) {
      filterSource.addEventListener('change', function () {
        activeSource = filterSource.value;
        currentPage = 1;
        loadContacts();
      });
    }

    var filterStatus = document.getElementById('filterStatus');
    if (filterStatus) {
      filterStatus.addEventListener('change', function () {
        activeStatus = filterStatus.value;
        currentPage = 1;
        loadContacts();
      });
    }

    // Pagination Click binds
    document.getElementById('prevPageBtn').addEventListener('click', function () {
      if (currentPage > 1) {
        loadContacts(currentPage - 1);
      }
    });

    document.getElementById('nextPageBtn').addEventListener('click', function () {
      if (currentPage < totalPages) {
        loadContacts(currentPage + 1);
      }
    });

    // B. ADD NEW MANUAL CONTACT
    var addModal = document.getElementById('addContactModal');
    var btnOpenAdd = document.getElementById('btnOpenAdd');
    var closeAddModalBtn = document.getElementById('closeAddModalBtn');
    var cancelAddBtn = document.getElementById('cancelAddBtn');
    var saveAddBtn = document.getElementById('saveAddBtn');
    var addForm = document.getElementById('addContactForm');

    if (btnOpenAdd) {
      btnOpenAdd.addEventListener('click', function () {
        addForm.reset();
        addModal.classList.add('show');
      });
    }

    function closeAddModal() {
      addModal.classList.remove('show');
      addForm.reset();
    }

    if (closeAddModalBtn) closeAddModalBtn.addEventListener('click', closeAddModal);
    if (cancelAddBtn) cancelAddBtn.addEventListener('click', closeAddModal);

    if (saveAddBtn) {
      saveAddBtn.addEventListener('click', async function () {
        var nameInput = document.getElementById('newContactName');
        var emailInput = document.getElementById('newContactEmail');
        var phoneInput = document.getElementById('newContactPhone');
        var sourceInput = document.getElementById('newContactSource');

        if (!nameInput.checkValidity() || !emailInput.checkValidity()) {
          addForm.reportValidity();
          return;
        }

        saveAddBtn.disabled = true;
        saveAddBtn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Saving...';

        try {
          const res = await API.contacts.add({
            name: nameInput.value.trim(),
            email: emailInput.value.trim(),
            phone: phoneInput.value.trim() || null,
            source: sourceInput.value
          });

          saveAddBtn.disabled = false;
          saveAddBtn.innerHTML = 'Save Contact';

          if (res && res.ok) {
            var msg = 'Contact added successfully!';
            if (res.data?.email_sent) {
              msg += ' Welcome email sent.';
            }
            showToast(msg);
            closeAddModal();
            loadContacts(1);
          } else {
            showToast('Error: ' + (res?.data?.error || 'Failed to save contact'));
          }
        } catch (err) {
          saveAddBtn.disabled = false;
          saveAddBtn.innerHTML = 'Save Contact';
          showToast('Failed to connect to API.');
        }
      });
    }

    // C. CSV IMPORT WIZARD
    var importModal = document.getElementById('importWizardModal');
    var btnOpenImport = document.getElementById('btnOpenImport');
    var closeImportModalBtn = document.getElementById('closeImportModalBtn');
    var btnImportPrev = document.getElementById('btnImportPrev');
    var btnImportNext = document.getElementById('btnImportNext');
    var csvFileInput = document.getElementById('csvFileInput');
    var csvDropZone = document.getElementById('csvDropZone');

    if (btnOpenImport) {
      btnOpenImport.addEventListener('click', function () {
        resetWizard();
        importModal.classList.add('show');
      });
    }

    function closeImportModal() {
      importModal.classList.remove('show');
      resetWizard();
    }

    if (closeImportModalBtn) closeImportModalBtn.addEventListener('click', closeImportModal);

    function resetWizard() {
      currentStep = 1;
      csvHeaders = [];
      csvRows = [];
      validContacts = [];
      invalidContactsCount = 0;
      csvFileInput.value = '';
      
      document.getElementById('importStep1').style.display = 'block';
      document.getElementById('importStep2').style.display = 'none';
      document.getElementById('importStep3').style.display = 'none';
      
      document.getElementById('step1Indicator').className = 'wizard-step active';
      document.getElementById('step2Indicator').className = 'wizard-step';
      document.getElementById('step3Indicator').className = 'wizard-step';

      btnImportPrev.style.display = 'none';
      btnImportNext.disabled = true;
      btnImportNext.textContent = 'Next';
      
      document.getElementById('validationLogsBox').style.display = 'none';
      document.getElementById('validationLogsFeed').innerHTML = '';
      document.getElementById('validRowCount').textContent = '0';
      document.getElementById('invalidRowCount').textContent = '0';

      document.getElementById('mapNameColumn').innerHTML = '<option value="">Select CSV Header...</option>';
      document.getElementById('mapEmailColumn').innerHTML = '<option value="">Select CSV Header...</option>';
      document.getElementById('mapPhoneColumn').innerHTML = '<option value="">Select CSV Header...</option>';
    }

    if (csvDropZone) {
      csvDropZone.addEventListener('click', function () { csvFileInput.click(); });
      csvDropZone.addEventListener('dragover', function (e) { e.preventDefault(); csvDropZone.classList.add('dragover'); });
      csvDropZone.addEventListener('dragleave', function () { csvDropZone.classList.remove('dragover'); });
      csvDropZone.addEventListener('drop', function (e) {
        e.preventDefault();
        csvDropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
          handleCsvFile(e.dataTransfer.files[0]);
        }
      });
    }

    if (csvFileInput) {
      csvFileInput.addEventListener('change', function () {
        if (this.files.length > 0) {
          handleCsvFile(this.files[0]);
        }
      });
    }

    function handleCsvFile(file) {
      if (!file.name.endsWith('.csv')) {
        showToast('Please upload a valid .csv file.');
        return;
      }

      var reader = new FileReader();
      reader.onload = function (e) {
        parseCSVText(e.target.result);
      };
      reader.readAsText(file);
    }

    function parseCSVText(text) {
      var lines = text.split(/\r\n|\n/).filter(function (line) {
        return line.trim().length > 0;
      });

      if (lines.length < 2) {
        showToast('CSV must contain a header row and at least one contact row.');
        return;
      }

      csvHeaders = parseCsvLine(lines[0]);
      csvRows = lines.slice(1).map(parseCsvLine);

      populateMappingSelects();
      btnImportNext.disabled = false;
      goToStep(2);
    }

    function parseCsvLine(line) {
      var arr = [];
      var cur = '';
      var inQuotes = false;

      for (var i = 0; i < line.length; i++) {
        var char = line[i];
        if (char === '"' || char === "'") {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          arr.push(cur.trim());
          cur = '';
        } else {
          cur += char;
        }
      }
      arr.push(cur.trim());
      return arr;
    }

    function populateMappingSelects() {
      var nameSel = document.getElementById('mapNameColumn');
      var emailSel = document.getElementById('mapEmailColumn');
      var phoneSel = document.getElementById('mapPhoneColumn');

      nameSel.innerHTML = '<option value="">Select CSV Header...</option>';
      emailSel.innerHTML = '<option value="">Select CSV Header...</option>';
      phoneSel.innerHTML = '<option value="">Select CSV Header...</option>';

      csvHeaders.forEach(function (h, idx) {
        var norm = h.toLowerCase().trim();
        var optName = new Option(h, idx);
        var optEmail = new Option(h, idx);
        var optPhone = new Option(h, idx);

        if (norm.includes('name') || norm.includes('full') || norm.includes('first')) optName.selected = true;
        if (norm.includes('email') || norm.includes('mail')) optEmail.selected = true;
        if (norm.includes('phone') || norm.includes('mobile') || norm.includes('tel')) optPhone.selected = true;

        nameSel.add(optName);
        emailSel.add(optEmail);
        phoneSel.add(optPhone);
      });
    }

    function goToStep(step) {
      currentStep = step;
      document.getElementById('importStep1').style.display = step === 1 ? 'block' : 'none';
      document.getElementById('importStep2').style.display = step === 2 ? 'block' : 'none';
      document.getElementById('importStep3').style.display = step === 3 ? 'block' : 'none';

      document.getElementById('step1Indicator').className = 'wizard-step' + (step >= 1 ? ' active' : '');
      document.getElementById('step2Indicator').className = 'wizard-step' + (step >= 2 ? ' active' : '');
      document.getElementById('step3Indicator').className = 'wizard-step' + (step >= 3 ? ' active' : '');

      btnImportPrev.style.display = step > 1 ? 'inline-block' : 'none';
      btnImportNext.textContent = step === 3 ? 'Import & Save' : 'Next';
    }

    btnImportPrev.addEventListener('click', function () {
      if (currentStep > 1) goToStep(currentStep - 1);
    });

    btnImportNext.addEventListener('click', function () {
      if (currentStep === 1) {
        if (csvHeaders.length > 0) goToStep(2);
      } else if (currentStep === 2) {
        validateAndPrepareContacts();
      } else if (currentStep === 3) {
        submitCSVImport();
      }
    });

    function validateAndPrepareContacts() {
      var nameIdx = document.getElementById('mapNameColumn').value;
      var emailIdx = document.getElementById('mapEmailColumn').value;
      var phoneIdx = document.getElementById('mapPhoneColumn').value;
      var sourceVal = document.getElementById('importSource').value;

      if (nameIdx === '' || emailIdx === '') {
        showToast('Please select which CSV headers correspond to Name and Email.');
        return;
      }

      nameIdx = parseInt(nameIdx, 10);
      emailIdx = parseInt(emailIdx, 10);
      if (phoneIdx !== '') phoneIdx = parseInt(phoneIdx, 10);

      validContacts = [];
      invalidContactsCount = 0;
      var logFeed = document.getElementById('validationLogsFeed');
      logFeed.innerHTML = '';

      var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      csvRows.forEach(function (row, index) {
        var rowNum = index + 2;
        if (row.length === 0 || (row.length === 1 && row[0].trim() === '')) return;

        var nameVal = row[nameIdx] ? row[nameIdx].trim() : '';
        var emailVal = row[emailIdx] ? row[emailIdx].trim() : '';
        var phoneVal = (phoneIdx !== '' && row[phoneIdx]) ? row[phoneIdx].trim() : '';

        var issues = [];
        if (!nameVal) issues.push('Missing Name');
        if (!emailVal) issues.push('Missing Email');
        else if (!emailRegex.test(emailVal)) issues.push(`Invalid Email Format ("${escapeHtml(emailVal)}")`);

        if (issues.length > 0) {
          invalidContactsCount++;
          var logLine = document.createElement('div');
          logLine.className = 'log-err-line';
          logLine.innerHTML = `<strong>Row ${rowNum}:</strong> ${issues.join(', ')} — <span style="color:var(--dash-text-secondary)">Skipped</span>`;
          logFeed.appendChild(logLine);
        } else {
          validContacts.push({
            name: nameVal,
            email: emailVal,
            phone: phoneVal || null,
            source: sourceVal
          });
        }
      });

      document.getElementById('validRowCount').textContent = validContacts.length;
      document.getElementById('invalidRowCount').textContent = invalidContactsCount;

      if (invalidContactsCount > 0) {
        document.getElementById('validationLogsBox').style.display = 'block';
      } else {
        document.getElementById('validationLogsBox').style.display = 'none';
      }

      goToStep(3);
    }

    async function submitCSVImport() {
      if (validContacts.length === 0) return;

      btnImportNext.disabled = true;
      btnImportNext.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Processing...';
      btnImportPrev.disabled = true;

      try {
        const res = await API.contacts.import(validContacts);
        btnImportNext.disabled = false;
        btnImportNext.textContent = 'Import & Save';
        btnImportPrev.disabled = false;

        if (res && res.ok) {
          showToast(`Successfully imported ${res.data?.count || validContacts.length} contacts!`);
          closeImportModal();
          loadContacts(1);
        } else {
          showToast('Error: ' + (res?.data?.error || 'Import failed'));
        }
      } catch (err) {
        btnImportNext.disabled = false;
        btnImportNext.textContent = 'Import & Save';
        btnImportPrev.disabled = false;
        showToast('Failed to post CSV import batch.');
      }
    }

    function escapeHtml(str) {
      if (typeof str !== 'string') return '';
      return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    // Page Entrance
    loadContacts(1);
    document.body.style.visibility = 'visible';
  });

})();
