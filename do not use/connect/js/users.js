/*
  Admin Users & Leads Section — Connect Module
  Filtering, Advanced Search, Export, Side-drawer, and Cloudflare D1 Synchronization
*/

(function () {
  'use strict';

  // Auth Guard
  if (typeof API !== 'undefined') API.requireAuth();

  // =============================================
  // DEFAULT INQUIRIES MOCK DATA (Fallback)
  // =============================================
  const defaultInquiries = [
    { id: "lead-01", firstName: "Rahul", surname: "Mehta", phone: "9825012345", email: "rahul.mehta@example.com", interestedProject: "Product Demo", inquiryType: "Web Inquiry", date: new Date(Date.now() - 3600000 * 24).toISOString() },
    { id: "lead-02", firstName: "Sneha", surname: "Patel", phone: "9012345678", email: "sneha.patel@example.com", interestedProject: "Enterprise Plan", inquiryType: "Walking Inquiry", date: new Date(Date.now() - 3600000 * 18).toISOString() },
    { id: "lead-03", firstName: "Vikram", surname: "Shah", phone: "8980123456", email: "vikram.shah@example.com", interestedProject: "General Inquiry", inquiryType: "Subscriber", date: new Date(Date.now() - 3600000 * 8).toISOString() },
    { id: "lead-04", firstName: "Neha", surname: "Sharma", phone: "7676767676", email: "neha.sharma@example.com", interestedProject: "Custom Support", inquiryType: "Existing Client", date: new Date(Date.now() - 3600000 * 2).toISOString() }
  ];

  // =============================================
  // DOM ELEMENTS
  // =============================================
  const tableBody = document.getElementById('inquiriesTableBody');
  const emptyState = document.getElementById('emptyState');
  
  // Metrics
  const countAllEl = document.getElementById('countAll');
  const countWebEl = document.getElementById('countWeb');
  const countWalkingEl = document.getElementById('countWalking');
  const countSubscriberEl = document.getElementById('countSubscriber');
  const countClientEl = document.getElementById('countClient');

  // Filters
  const tabButtons = document.querySelectorAll('.filter-tab');
  const searchQuery = document.getElementById('searchQuery');
  const filterProject = document.getElementById('filterProject');
  const filterDate = document.getElementById('filterDate');

  // Actions
  const exportCsvBtn = document.getElementById('exportCsvBtn');
  const exportJsonBtn = document.getElementById('exportJsonBtn');

  // Drawer
  const openDrawerBtn = document.getElementById('openDrawerBtn');
  const closeDrawerBtn = document.getElementById('closeDrawerBtn');
  const drawerOverlay = document.getElementById('drawerOverlay');
  const sideDrawer = document.getElementById('sideDrawer');
  const drawerForm = document.getElementById('drawerForm');
  const drawerSubmitBtn = document.getElementById('drawerSubmitBtn');

  // Drawer Fields
  const drawerFirstName = document.getElementById('drawerFirstName');
  const drawerSurname = document.getElementById('drawerSurname');
  const drawerPhone = document.getElementById('drawerPhone');
  const drawerEmail = document.getElementById('drawerEmail');
  const drawerProject = document.getElementById('drawerProject');
  const drawerType = document.getElementById('drawerType');

  // Toast
  const toastMessage = document.getElementById('toastMessage');

  // State
  let inquiries = [];
  let activeTab = 'all';

  // =============================================
  // DATA MANAGEMENT (Real Cloudflare D1 API)
  // =============================================
  async function loadData() {
    try {
      if (typeof API !== 'undefined' && API.session.isLoggedIn()) {
        const res = await API.inquiries.list();
        if (res && res.ok && res.data.data) {
          inquiries = res.data.data.map(r => ({
            id: String(r.id),
            firstName: r.first_name,
            surname: r.surname,
            phone: r.phone,
            email: r.email || '',
            interestedProject: r.notes || 'General Inquiry',
            inquiryType: r.inquiry_type,
            date: r.created_at
          }));
          updateMetrics();
          renderTable();
          return;
        }
      }
    } catch (err) {
      console.warn('[Users] API unavailable, using localStorage fallback:', err);
    }

    // Fallback to localStorage
    const data = localStorage.getItem('inquiries');
    if (!data) {
      localStorage.setItem('inquiries', JSON.stringify(defaultInquiries));
      inquiries = [...defaultInquiries];
    } else {
      try {
        inquiries = JSON.parse(data);
      } catch {
        inquiries = [...defaultInquiries];
      }
    }
    updateMetrics();
    renderTable();
  }

  function saveData() {
    localStorage.setItem('inquiries', JSON.stringify(inquiries));
    updateMetrics();
    renderTable();
  }

  // =============================================
  // TOAST SYSTEM
  // =============================================
  function showToast(message) {
    if (!toastMessage) return;
    toastMessage.textContent = message;
    toastMessage.className = 'save-toast active';
    
    setTimeout(() => {
      toastMessage.className = 'save-toast';
    }, 3000);
  }

  // =============================================
  // METRICS UPDATE
  // =============================================
  function updateMetrics() {
    if (!countAllEl) return;
    countAllEl.textContent = inquiries.length;
    countWebEl.textContent = inquiries.filter(x => x.inquiryType === 'Web Inquiry').length;
    countWalkingEl.textContent = inquiries.filter(x => x.inquiryType === 'Walking Inquiry').length;
    countSubscriberEl.textContent = inquiries.filter(x => x.inquiryType === 'Subscriber').length;
    countClientEl.textContent = inquiries.filter(x => x.inquiryType === 'Existing Client').length;
  }

  // =============================================
  // DATE FORMATTER
  // =============================================
  function formatDate(isoString) {
    if (!isoString) return '—';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return isoString;

    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = date.toDateString() === yesterday.toDateString();

    const optionsTime = { hour: '2-digit', minute: '2-digit' };
    const timeStr = date.toLocaleTimeString([], optionsTime);

    if (isToday) return `Today, ${timeStr}`;
    if (isYesterday) return `Yesterday, ${timeStr}`;

    const optionsDate = { month: 'short', day: 'numeric', year: 'numeric' };
    return `${date.toLocaleDateString([], optionsDate)}, ${timeStr}`;
  }

  // =============================================
  // RENDERING
  // =============================================
  function renderTable() {
    if (!tableBody) return;

    const query = searchQuery ? searchQuery.value.toLowerCase().trim() : '';
    const proj = filterProject ? filterProject.value : '';
    const timeRange = filterDate ? filterDate.value : '';

    const filtered = inquiries.filter(item => {
      if (activeTab !== 'all' && item.inquiryType !== activeTab) return false;

      if (query) {
        const fullName = `${item.firstName || ''} ${item.surname || ''}`.toLowerCase();
        const emailMatch = (item.email || '').toLowerCase().includes(query);
        const phoneMatch = (item.phone || '').includes(query);
        if (!fullName.includes(query) && !emailMatch && !phoneMatch) return false;
      }

      if (proj && item.interestedProject !== proj) return false;

      if (timeRange) {
        const itemDate = new Date(item.date);
        const now = new Date();
        const diffTime = Math.abs(now - itemDate);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (timeRange === 'today' && itemDate.toDateString() !== now.toDateString()) return false;
        if (timeRange === 'week' && diffDays > 7) return false;
        if (timeRange === 'month' && diffDays > 30) return false;
      }

      return true;
    });

    tableBody.innerHTML = '';

    if (filtered.length === 0) {
      if (emptyState) emptyState.style.display = 'flex';
      return;
    } else {
      if (emptyState) emptyState.style.display = 'none';
    }

    filtered.forEach(item => {
      const tr = document.createElement('tr');
      
      let badgeClass = 'web-inquiry';
      if (item.inquiryType === 'Walking Inquiry') badgeClass = 'walking-inquiry';
      if (item.inquiryType === 'Subscriber') badgeClass = 'subscriber';
      if (item.inquiryType === 'Existing Client') badgeClass = 'existing-client';

      tr.innerHTML = `
        <td><strong>${escapeHtml(item.firstName)} ${escapeHtml(item.surname)}</strong></td>
        <td>${escapeHtml(item.phone)}</td>
        <td>${escapeHtml(item.email || '—')}</td>
        <td>${escapeHtml(item.interestedProject || 'General')}</td>
        <td><span class="source-badge ${badgeClass}">${escapeHtml(item.inquiryType)}</span></td>
        <td>${formatDate(item.date)}</td>
        <td style="text-align: right;">
          <button class="btn-delete" data-id="${item.id}" title="Delete Lead">
            <i class="fas fa-trash-can"></i>
          </button>
        </td>
      `;

      // Hook up delete (API + state)
      tr.querySelector('.btn-delete').addEventListener('click', async function () {
        const id = this.getAttribute('data-id');
        if (confirm('Are you sure you want to delete this lead?')) {
          try {
            if (typeof API !== 'undefined' && API.session.isLoggedIn()) {
              await API.inquiries.delete(id);
            }
          } catch (_) {}
          inquiries = inquiries.filter(x => String(x.id) !== String(id));
          saveData();
          showToast('Lead deleted successfully!');
        }
      });

      tableBody.appendChild(tr);
    });
  }

  function escapeHtml(str) {
    if (!str || typeof str !== 'string') return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // =============================================
  // EVENT LISTENERS (FILTERS)
  // =============================================
  tabButtons.forEach(btn => {
    btn.addEventListener('click', function () {
      tabButtons.forEach(x => x.classList.remove('active'));
      this.classList.add('active');
      activeTab = this.getAttribute('data-type');
      renderTable();
    });
  });

  if (searchQuery) searchQuery.addEventListener('input', renderTable);
  if (filterProject) filterProject.addEventListener('change', renderTable);
  if (filterDate) filterDate.addEventListener('change', renderTable);

  // =============================================
  // EXPORTS
  // =============================================
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', function () {
      if (inquiries.length === 0) {
        showToast('No inquiries to export');
        return;
      }

      let csvContent = "data:text/csv;charset=utf-8,";
      csvContent += "ID,First Name,Surname,Phone,Email,Interested Category,Inquiry Type,Date Logged\n";

      inquiries.forEach(item => {
        const row = [
          `"${item.id}"`,
          `"${item.firstName || ''}"`,
          `"${item.surname || ''}"`,
          `"${item.phone || ''}"`,
          `"${item.email || ''}"`,
          `"${item.interestedProject || ''}"`,
          `"${item.inquiryType || ''}"`,
          `"${item.date || ''}"`
        ].join(",");
        csvContent += row + "\n";
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `leads_export_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('CSV export downloaded!');
    });
  }

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', function () {
      if (inquiries.length === 0) {
        showToast('No inquiries to export');
        return;
      }

      const jsonString = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(inquiries, null, 2));
      const link = document.createElement("a");
      link.setAttribute("href", jsonString);
      link.setAttribute("download", `leads_export_${Date.now()}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('JSON export downloaded!');
    });
  }

  // =============================================
  // DRAWER TOGGLE
  // =============================================
  function openDrawer() {
    if (drawerOverlay) drawerOverlay.classList.add('active');
    if (sideDrawer) sideDrawer.classList.add('active');
    setTimeout(() => { if (drawerFirstName) drawerFirstName.focus(); }, 150);
  }

  function closeDrawer() {
    if (drawerOverlay) drawerOverlay.classList.remove('active');
    if (sideDrawer) sideDrawer.classList.remove('active');
    if (drawerForm) drawerForm.reset();
  }

  if (openDrawerBtn) openDrawerBtn.addEventListener('click', openDrawer);
  if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', closeDrawer);
  if (drawerOverlay) drawerOverlay.addEventListener('click', closeDrawer);

  // =============================================
  // DRAWER FORM SUBMISSION (Connected to D1 API)
  // =============================================
  if (drawerForm) {
    drawerForm.addEventListener('submit', async function (e) {
      e.preventDefault();

      let hasError = false;

      [drawerFirstName, drawerSurname, drawerPhone, drawerEmail, drawerProject, drawerType].forEach(el => {
        if (!el) return;
        el.classList.remove('error');
        if (!el.value) {
          el.classList.add('error');
          hasError = true;
        }
      });

      if (hasError) {
        showToast('Please fill in all details.');
        return;
      }

      drawerSubmitBtn.classList.add('loading');
      drawerSubmitBtn.disabled = true;

      const newInquiry = {
        firstName: drawerFirstName.value.trim(),
        surname: drawerSurname.value.trim(),
        phone: drawerPhone.value.trim(),
        email: drawerEmail.value.trim(),
        interestedProject: drawerProject.value,
        inquiryType: drawerType.value
      };

      let created = false;
      try {
        if (typeof API !== 'undefined' && API.session.isLoggedIn()) {
          const res = await API.inquiries.create(newInquiry);
          if (res && res.ok && res.data?.data) {
            newInquiry.id = String(res.data.data.id);
            newInquiry.date = res.data.data.createdAt;
            created = true;
          }
        }
      } catch (err) {
        console.warn('[Users] API create failed, using local fallback:', err);
      }

      if (!created) {
        newInquiry.id = String(Date.now());
        newInquiry.date = new Date().toISOString();
      }

      inquiries.unshift(newInquiry);
      saveData();

      drawerSubmitBtn.classList.remove('loading');
      drawerSubmitBtn.disabled = false;
      closeDrawer();
      showToast('New lead recorded successfully!');
    });
  }

  // =============================================
  // PROFILE DROPDOWN
  // =============================================
  const profileContainer = document.querySelector('.profile-dropdown-container');
  const profileBtn = document.getElementById('topProfileBtn');
  
  if (profileContainer && profileBtn) {
    profileBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      profileContainer.classList.toggle('active');
    });
    
    document.addEventListener('click', function (e) {
      if (!profileContainer.contains(e.target)) {
        profileContainer.classList.remove('active');
      }
    });
  }

  // Logout
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async function (e) {
      e.preventDefault();
      showToast('Logging out...');
      if (typeof API !== 'undefined') {
        await API.auth.logout();
      } else {
        setTimeout(() => { window.location.href = 'index.html'; }, 800);
      }
    });
  }

  // =============================================
  // INITIALIZATION
  // =============================================
  loadData();

  window.addEventListener('storage', function (e) {
    if (e.key === 'inquiries') {
      loadData();
    }
  });

})();
