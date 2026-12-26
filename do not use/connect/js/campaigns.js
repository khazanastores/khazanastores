/*
  Marketing & Campaigns Section — 7 Days Creation
  Logic for Campaign listings & metrics tables
*/

(function () {
  'use strict';

  // Auth Guard
  if (typeof API !== 'undefined') API.requireAuth();

  // =============================================
  // DETECT PAGE TYPE
  // =============================================
  const isEmailPage = document.getElementById('tabEmailList') !== null || document.querySelector('title').textContent.includes('Email');
  const isWhatsappPage = document.getElementById('tabWaList') !== null || document.querySelector('title').textContent.includes('WhatsApp');

  // =============================================
  // DEFAULT MOCK CAMPAIGNS
  // =============================================
  const defaultEmailCampaigns = [
    { id: 1, name: "Summer Solstice Special", subject: "Exclusive 10% Off Signature Tower Bookings", audience: "All Inquiries", status: "Sent", date: "2026-06-20T10:00:00.000Z", openRate: "28.4%", clickRate: "5.1%" },
    { id: 2, name: "Weekly Project Digest", subject: "New property listings in Bodakdev", audience: "Subscriber", status: "Sent", date: "2026-06-22T08:30:00.000Z", openRate: "22.1%", clickRate: "3.9%" },
    { id: 3, name: "Followup: Walkin leads", subject: "Thank you for visiting Creation Residency", audience: "Walking Inquiry", status: "Scheduled", date: "2026-06-24T10:00:00.000Z", openRate: "—", clickRate: "—" }
  ];

  const defaultWhatsappCampaigns = [
    { id: 1, name: "VIP Project Launch Invite", template: "VIP Launch", audience: "Existing Client", status: "Sent", date: "2026-06-18T11:00:00.000Z", delivered: "99.4%", read: "89.2%" },
    { id: 2, name: "Site Visit Confirmation Request", template: "Site Visit", audience: "Web Inquiry", status: "Sent", date: "2026-06-21T15:30:00.000Z", delivered: "98.7%", read: "84.5%" }
  ];

  // =============================================
  // DOM ELEMENTS
  // =============================================
  const tableBody = document.getElementById('campaignTableBody');
  const totalSentEl = document.getElementById('totalSent');
  const toastMessage = document.getElementById('toastMessage');

  // State
  let campaigns = [];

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
  // DATA CONTROLLERS
  // =============================================
  async function loadCampaigns() {
    try {
      if (typeof API !== 'undefined' && API.session.isLoggedIn()) {
        if (isEmailPage) {
          const res = await API.campaigns.email.list();
          if (res && res.ok && res.data.data) {
            campaigns = res.data.data.map(c => ({
              id: c.id,
              name: c.name,
              subject: c.subject,
              audience: c.audience,
              status: c.status,
              date: c.sent_at || c.created_at,
              openRate: c.open_rate || '0.0%',
              clickRate: c.click_rate || '0.0%'
            }));
            renderCampaignTable();
            updateCampaignMetrics();
            return;
          }
        } else if (isWhatsappPage) {
          const res = await API.campaigns.whatsapp.list();
          if (res && res.ok && res.data.data) {
            campaigns = res.data.data.map(c => ({
              id: c.id,
              name: c.name,
              template: c.template_name,
              audience: c.audience,
              status: c.status,
              date: c.sent_at || c.created_at,
              delivered: c.delivered_rate || '—',
              read: c.read_rate || '—'
            }));
            renderCampaignTable();
            updateCampaignMetrics();
            return;
          }
        }
      }
    } catch (err) {
      console.warn('[Campaigns] API error, falling back to localStorage:', err);
    }

    // Fallback to localStorage
    if (isEmailPage) {
      const data = localStorage.getItem('email_campaigns');
      if (!data) {
        localStorage.setItem('email_campaigns', JSON.stringify(defaultEmailCampaigns));
        campaigns = [...defaultEmailCampaigns];
      } else {
        campaigns = JSON.parse(data);
      }
    } else if (isWhatsappPage) {
      const data = localStorage.getItem('whatsapp_campaigns');
      if (!data) {
        localStorage.setItem('whatsapp_campaigns', JSON.stringify(defaultWhatsappCampaigns));
        campaigns = [...defaultWhatsappCampaigns];
      } else {
        campaigns = JSON.parse(data);
      }
    }
    renderCampaignTable();
    updateCampaignMetrics();
  }

  function updateCampaignMetrics() {
    if (!totalSentEl) return;
    let base = isEmailPage ? 14285 : 8412;
    const sentCount = campaigns.filter(c => c.status === 'Sent').length;
    totalSentEl.textContent = (base + sentCount).toLocaleString();
  }

  // =============================================
  // DATE FORMATTER
  // =============================================
  function formatDate(isoString) {
    if (!isoString) return '—';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return isoString;

    const options = { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' };
    return date.toLocaleDateString([], options);
  }

  // =============================================
  // TABLE RENDERING
  // =============================================
  function renderCampaignTable() {
    if (!tableBody) return;
    tableBody.innerHTML = '';

    campaigns.forEach(c => {
      const tr = document.createElement('tr');
      const statusClass = c.status === 'Sent' ? 'sent' : (c.status === 'Scheduled' ? 'scheduled' : 'draft');
      
      if (isEmailPage) {
        tr.innerHTML = `
          <td><strong>${c.name}</strong></td>
          <td>${c.subject}</td>
          <td><span class="source-badge subscriber" style="border:none;">${c.audience}</span></td>
          <td><span class="status-badge-c ${statusClass}">${c.status}</span></td>
          <td>${formatDate(c.date)}</td>
          <td>
            <span style="font-weight:600;">${c.openRate}</span> Open / <span style="font-weight:600;">${c.clickRate}</span> Click
          </td>
        `;
      } else if (isWhatsappPage) {
        tr.innerHTML = `
          <td><strong>${c.name}</strong></td>
          <td>${c.template || 'Custom Message'}</td>
          <td><span class="source-badge subscriber" style="border:none;">${c.audience}</span></td>
          <td><span class="status-badge-c ${statusClass}">${c.status}</span></td>
          <td>${formatDate(c.date)}</td>
          <td>
            <span style="font-weight:600;">${c.delivered || '100%'}</span> Deliv / <span style="font-weight:600;">${c.read || '—'}</span> Read
          </td>
        `;
      }

      tableBody.appendChild(tr);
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
        setTimeout(function () {
          window.location.href = 'index.html';
        }, 1000);
      }
    });
  }

  // =============================================
  // CAMPAIGN JOBS (Scheduled Queue)
  // =============================================
  const jobsTableBody = document.getElementById('jobsTableBody');
  const refreshJobsBtn = document.getElementById('refreshJobsBtn');

  function formatDateShort(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  async function loadJobs() {
    if (!jobsTableBody) return;
    jobsTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:#94a3b8;font-size:13px;"><i class="fas fa-circle-notch fa-spin" style="font-size:18px;display:block;margin-bottom:8px;"></i>Loading...</td></tr>';

    const apiBase = (typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL) ? CONFIG.API_BASE_URL : '';

    try {
      const res = await API.campaigns.jobs.list();
      const data = res?.data || {};

      if (!res.ok || !data.success || !Array.isArray(data.jobs) || data.jobs.length === 0) {
        jobsTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:32px;color:#94a3b8;font-size:13px;"><i class="fas fa-calendar-xmark" style="font-size:22px;display:block;margin-bottom:10px;"></i>No scheduled campaigns yet.</td></tr>';
        return;
      }

      jobsTableBody.innerHTML = '';
      data.jobs.forEach(job => {
        const pct         = job.total_count > 0 ? Math.round((job.sent_count / job.total_count) * 100) : 0;
        const statusClass = job.status === 'completed' ? 'sent' : job.status === 'running' ? 'scheduled' : 'draft';
        const statusLabel = job.status === 'completed' ? 'Completed' : job.status === 'running' ? 'Running' : job.status === 'queued' ? 'Queued' : job.status;
        const canRun = job.status !== 'completed';

        const tr = document.createElement('tr');
        tr.innerHTML =
          '<td><strong>' + (job.name || '—') + '</strong></td>' +
          '<td>' + (job.subject || '—') + '</td>' +
          '<td>' +
            '<div style="display:flex;align-items:center;gap:8px;">' +
              '<div style="flex:1;background:#f0f0f0;border-radius:99px;height:6px;min-width:60px;">' +
                '<div style="background:#3b82f6;border-radius:99px;height:6px;width:' + pct + '%;transition:width 0.3s;"></div>' +
              '</div>' +
              '<span style="font-size:12px;font-weight:600;color:#3b82f6;white-space:nowrap;">' + job.sent_count + '/' + job.total_count + '</span>' +
            '</div>' +
          '</td>' +
          '<td>' + (job.batch_size || 50) + ' / ' + (job.delay_hours <= 0.5 ? '30 min' : job.delay_hours === 1 ? '1 hr' : job.delay_hours + ' hr') + '</td>' +
          '<td><span class="status-badge-c ' + statusClass + '">' + statusLabel + '</span></td>' +
          '<td style="font-size:12px;">' + (job.status === 'completed' ? formatDateShort(job.completed_at) : formatDateShort(job.next_run_at)) + '</td>' +
          '<td>' +
            (canRun
              ? '<div style="display:flex;gap:6px;">' +
                  '<button type="button" class="action-btn btn-run-batch" data-id="' + job.id + '" style="font-size:11px;padding:5px 12px;background:#3b82f6;color:#fff;border:none;cursor:pointer;border-radius:6px;"><i class="fas fa-play"></i> Run Batch</button>' +
                  '<button type="button" class="action-btn btn-cancel-job" data-id="' + job.id + '" style="font-size:11px;padding:5px 12px;background:#ef4444;color:#fff;border:none;cursor:pointer;border-radius:6px;"><i class="fas fa-trash"></i> Cancel</button>' +
                '</div>'
              : '<span style="font-size:11px;color:#94a3b8;">Done</span>'
            ) +
          '</td>';
        jobsTableBody.appendChild(tr);
      });

      // Bind run batch buttons
      jobsTableBody.querySelectorAll('.btn-run-batch').forEach(btn => {
        btn.addEventListener('click', async function () {
          const jobId = this.getAttribute('data-id');
          this.disabled = true;
          this.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Sending...';
          try {
            const res = await API.campaigns.jobs.run(jobId);
            const data = res?.data || {};
            if (res.ok && data.success) {
              showToast(data.message || 'Batch sent!');
              loadJobs();
              loadCampaigns();
            } else {
              showToast('Failed: ' + (data.error || 'Unknown error'));
              this.disabled = false;
              this.innerHTML = '<i class="fas fa-play"></i> Run Batch';
            }
          } catch (err) {
            showToast('Network error running batch.');
            this.disabled = false;
            this.innerHTML = '<i class="fas fa-play"></i> Run Batch';
          }
        });
      });

      // Bind cancel buttons
      jobsTableBody.querySelectorAll('.btn-cancel-job').forEach(btn => {
        btn.addEventListener('click', async function () {
          const jobId = this.getAttribute('data-id');
          if (!confirm('Are you sure you want to cancel this scheduled campaign?')) return;
          this.disabled = true;
          this.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Cancelling...';
          try {
            const res = await API.campaigns.jobs.cancel(jobId);
            const data = res?.data || {};
            if (res.ok && data.success) {
              showToast('Campaign cancelled successfully!');
              loadJobs();
              loadCampaigns();
            } else {
              showToast('Failed to cancel: ' + (data.error || 'Unknown error'));
              this.disabled = false;
              this.innerHTML = '<i class="fas fa-trash"></i> Cancel';
            }
          } catch (err) {
            showToast('Network error cancelling job.');
            this.disabled = false;
            this.innerHTML = '<i class="fas fa-trash"></i> Cancel';
          }
        });
      });

    } catch (err) {
      console.warn('[campaigns.js] Failed to load jobs:', err.message);
      if (jobsTableBody) {
        jobsTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:#ef4444;font-size:13px;">Failed to load scheduled campaigns.</td></tr>';
      }
    }
  }

  if (refreshJobsBtn) {
    refreshJobsBtn.addEventListener('click', loadJobs);
  }

  // =============================================
  // NOTIFICATION BADGE SYNC
  // =============================================
  function updateGlobalBellBadge() {
    const notifications = JSON.parse(localStorage.getItem('notifications') || '[]');
    const unreadCount = notifications.filter(n => !n.read).length;
    const bellBadges = document.querySelectorAll('.notif-badge');
    bellBadges.forEach(badge => {
      if (unreadCount > 0) {
        badge.style.display = 'block';
        badge.textContent = unreadCount;
      } else {
        badge.style.display = 'none';
      }
    });
  }

  // =============================================
  // INITIALIZATION
  // =============================================
  (async function() {
    await loadCampaigns();
    loadJobs();
    updateGlobalBellBadge();
  })();

  window.addEventListener('storage', function (e) {
    if (e.key === 'notifications') {
      updateGlobalBellBadge();
    }
  });

})();


