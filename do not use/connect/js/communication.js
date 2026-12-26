/**
 * Advanced Email Builder & Campaign Broadcast Controller
 * Path: connect/js/communication.js
 * Adapted from Area Square Feet superadmin for 7 Days Creation Connect
 */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {

    /* ============================================================
       BRAND COLORS (updated to use #E96E28 orange)
       ============================================================ */
    var BRAND_ACCENT  = '#E96E28';  // Admin primary orange
    var BRAND_DARK    = '#1a1a1a';  // Deep near-black
    var BRAND_WHITE   = '#ffffff';

    /* ============================================================
       STATE
       ============================================================ */
    var blocks = [];
    var selectedBlockId = null;
    var dragSourceId = null;
    var paletteType = null;
    var brandSettings = {
      site_name: '7 Days Creation',
      site_url: 'https://7dayscreation.com',
      site_logo: ''
    };

    /* ============================================================
       DOM REFERENCES
       ============================================================ */
    var emailCanvas       = document.getElementById('emailCanvas');
    var canvasEmptyHint   = document.getElementById('canvasEmptyHint');
    var inspectorBody     = document.getElementById('inspectorBody');
    var inspectorHint     = document.getElementById('inspectorHint');
    var previewIframe     = document.getElementById('emailPreviewIframe');
    var previewSubject    = document.getElementById('previewSubjectDisplay');
    var deviceWrapper     = document.getElementById('deviceFrameWrapper');
    var subjectInput      = document.getElementById('campaignSubject');
    var audienceSelect    = document.getElementById('campaignAudience');
    var individualField   = document.getElementById('individualEmailField');
    var individualInput   = document.getElementById('individualEmail');
    var logsTbody         = document.getElementById('logsTableBody');
    var templateLoadSelect = document.getElementById('templateLoadSelect');
    var previewCard       = document.getElementById('previewCard');
    var templatesGrid     = document.getElementById('templatesGrid');
    var templateCountEl   = document.getElementById('templateCount');

    /* ============================================================
       UTILITIES
       ============================================================ */
    function uid() {
      return 'blk_' + Math.random().toString(36).substr(2, 9);
    }

    function showToast(message, type) {
      var existing = document.querySelector('.save-toast');
      if (existing) existing.remove();
      type = type || 'success';
      var iconMap = { success: 'fa-check-circle', error: 'fa-circle-xmark', info: 'fa-circle-info' };
      var toast = document.createElement('div');
      toast.className = 'save-toast toast-' + type;
      toast.innerHTML = '<i class="fas ' + (iconMap[type] || 'fa-check-circle') + ' lime-check"></i> ' + message;
      document.body.appendChild(toast);
      setTimeout(function () {
        toast.classList.add('toast-exit');
        setTimeout(function () { toast.remove(); }, 350);
      }, 4500);
    }

    function escapeHtml(str) {
      if (typeof str !== 'string') return '';
      return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
    }

    function fetchWithRetry(url, options, retries, delay) {
      retries = retries !== undefined ? retries : 3;
      delay   = delay   !== undefined ? delay   : 1000;
      return fetch(url, options).catch(function (err) {
        if (retries <= 1) throw err;
        return new Promise(function (res) { setTimeout(res, delay); }).then(function () {
          return fetchWithRetry(url, options, retries - 1, delay);
        });
      });
    }

    /* ============================================================
       TAB SWITCHING
       ============================================================ */
    document.querySelectorAll('.studio-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        document.querySelectorAll('.studio-tab').forEach(function (t) { t.classList.remove('active'); });
        document.querySelectorAll('.studio-panel').forEach(function (p) { p.classList.remove('active'); });
        this.classList.add('active');
        var panelId = 'panel' + capitalize(this.getAttribute('data-tab'));
        var panel = document.getElementById(panelId);
        if (panel) panel.classList.add('active');
        if (this.getAttribute('data-tab') === 'logs') loadCampaignLogs();
        if (this.getAttribute('data-tab') === 'templates') loadTemplatesTab();
      });
    });

    document.getElementById('btnRefreshLogs') && document.getElementById('btnRefreshLogs').addEventListener('click', loadCampaignLogs);

    function capitalize(str) { return str.charAt(0).toUpperCase() + str.slice(1); }

    /* ============================================================
       AUDIENCE SELECT
       ============================================================ */
    if (audienceSelect) {
      audienceSelect.addEventListener('change', function () {
        if (individualField) individualField.style.display = audienceSelect.value === 'individual' ? 'flex' : 'none';
      });
    }

    /* ============================================================
       PREVIEW TOGGLE
       ============================================================ */
    var previewVisible = false;

    function togglePreview() {
      previewVisible = !previewVisible;
      if (previewCard) previewCard.style.display = previewVisible ? 'block' : 'none';
      var label = previewVisible ? '<i class="fas fa-eye-slash"></i> Hide' : '<i class="fas fa-eye"></i> Preview';
      var fullLabel = previewVisible ? '<i class="fas fa-eye-slash"></i> Hide Preview' : '<i class="fas fa-eye"></i> Preview';
      var btnPT = document.getElementById('btnPreviewToggle');
      var btnPB = document.getElementById('btnPreviewBottom');
      if (btnPT) btnPT.innerHTML = fullLabel;
      if (btnPB) btnPB.innerHTML = label;
      if (previewVisible) updatePreview();
    }

    var btnPT = document.getElementById('btnPreviewToggle');
    var btnPB = document.getElementById('btnPreviewBottom');
    if (btnPT) btnPT.addEventListener('click', togglePreview);
    if (btnPB) btnPB.addEventListener('click', togglePreview);

    var btnDD = document.getElementById('btnDeviceDesktop');
    var btnDM = document.getElementById('btnDeviceMobile');
    if (btnDD) btnDD.addEventListener('click', function () {
      btnDD.classList.add('active'); if (btnDM) btnDM.classList.remove('active');
      if (deviceWrapper) deviceWrapper.classList.remove('mobile');
    });
    if (btnDM) btnDM.addEventListener('click', function () {
      btnDM.classList.add('active'); if (btnDD) btnDD.classList.remove('active');
      if (deviceWrapper) deviceWrapper.classList.add('mobile');
    });

    if (subjectInput) {
      subjectInput.addEventListener('input', function () {
        var val = subjectInput.value.trim();
        if (previewSubject) previewSubject.textContent = val ? 'Subject: ' + val : 'Subject: —';
        if (previewVisible) updatePreview();
      });
    }

    /* ============================================================
       CLEAR CANVAS
       ============================================================ */
    var btnClear = document.getElementById('btnClearCanvas');
    if (btnClear) btnClear.addEventListener('click', function () {
      if (blocks.length === 0) return;
      if (!confirm('Clear all blocks from the canvas?')) return;
      blocks = [];
      selectedBlockId = null;
      renderInspector(null);
      renderCanvas();
    });

    /* ============================================================
       BLOCK DEFAULTS — includes new 2-column blocks
       ============================================================ */
    function createBlock(type, extraData) {
      var defaults = {
        heading:      { text: 'Your Heading Here', fontSize: '24', fontWeight: '700', color: '#18181b', align: 'left' },
        text:         { text: 'Your message text goes here. Edit this to add your campaign content.', fontSize: '14', color: '#334155', align: 'left' },
        image:        { src: '', alt: 'Email image', width: '100%', borderRadius: '6', align: 'center' },
        button:       { text: 'Learn More', url: 'https://7dayscreation.com', bgColor: BRAND_ACCENT, textColor: '#ffffff', align: 'center', borderRadius: '6' },
        divider:      { color: '#e2e8f0', height: '1' },
        spacer:       { height: '24' },
        social:       { facebook: 'https://facebook.com', twitter: 'https://twitter.com', instagram: 'https://instagram.com', youtube: '' },
        highlight:    { text: 'Important announcement for our clients and subscribers.', bgColor: 'rgba(233,110,40,0.08)', borderColor: BRAND_ACCENT },
        imgLeftText:  { src: '', alt: 'Feature image', imgWidth: '40%', heading: 'Feature Highlight', text: 'Describe the key highlights here.', headingColor: '#18181b', textColor: '#475569' },
        imgRightText: { src: '', alt: 'Feature image', imgWidth: '40%', heading: 'Feature Highlight', text: 'Describe the key highlights here.', headingColor: '#18181b', textColor: '#475569' }
      };
      var block = Object.assign({ id: uid(), type: type }, defaults[type] || {});
      if (extraData) Object.assign(block, extraData);
      return block;
    }

    /* ============================================================
       RENDER BLOCK HTML (Canvas display)
       ============================================================ */
    function renderBlockHtml(block) {
      switch (block.type) {
        case 'heading':
          return '<div class="block-heading-render" style="font-size:' + block.fontSize + 'px;font-weight:' + block.fontWeight + ';color:' + block.color + ';text-align:' + block.align + ';">' + escapeHtml(block.text) + '</div>';

        case 'text':
          return '<div class="block-text-render" style="font-size:' + block.fontSize + 'px;color:' + block.color + ';text-align:' + block.align + ';">' + block.text.replace(/\n/g, '<br>') + '</div>';

        case 'image':
          var imgAlign = block.align || 'center';
          var imgMargin = imgAlign === 'center' ? '0 auto' : (imgAlign === 'right' ? '0 0 0 auto' : '0');
          if (block.src) return '<img class="block-image-render" src="' + escapeHtml(block.src) + '" alt="' + escapeHtml(block.alt) + '" style="border-radius:' + block.borderRadius + 'px;width:' + block.width + ';display:block;margin:' + imgMargin + ';">';
          return '<div class="block-image-placeholder"><i class="fas fa-image"></i><span>Drop image URL in inspector</span></div>';

        case 'button':
          return '<div style="text-align:' + block.align + ';"><span class="block-button-render" style="background:' + block.bgColor + ';color:' + block.textColor + ';border-radius:' + block.borderRadius + 'px;">' + escapeHtml(block.text) + '</span></div>';

        case 'divider':
          return '<div class="block-divider-render" style="background:' + block.color + ';height:' + block.height + 'px;"></div>';

        case 'spacer':
          return '<div class="block-spacer-render" style="height:' + block.height + 'px;"><span>' + block.height + 'px spacer</span></div>';

        case 'social':
          var sh = '<div class="block-social-render">';
          if (block.facebook) sh += '<a class="block-social-btn social-fb" href="#"><i class="fab fa-facebook-f"></i></a>';
          if (block.twitter)  sh += '<a class="block-social-btn social-tw" href="#"><i class="fab fa-x-twitter"></i></a>';
          if (block.instagram) sh += '<a class="block-social-btn social-ig" href="#"><i class="fab fa-instagram"></i></a>';
          if (block.youtube)  sh += '<a class="block-social-btn social-yt" href="#"><i class="fab fa-youtube"></i></a>';
          sh += '</div>';
          return sh;

        case 'highlight':
          return '<div class="block-highlight-render" style="background:' + block.bgColor + ';border-left-color:' + block.borderColor + ';">' + escapeHtml(block.text) + '</div>';

        case 'pricelist':
          return renderPriceListBlockHtml(block);

        case 'imgLeftText':
          return '<div class="block-two-col">' +
            '<div class="block-two-col-img" style="width:' + block.imgWidth + ';">' +
              (block.src ? '<img src="' + escapeHtml(block.src) + '" alt="' + escapeHtml(block.alt) + '" style="width:100%;border-radius:8px;display:block;">' : '<div class="block-image-placeholder"><i class="fas fa-image"></i><span>Image URL</span></div>') +
            '</div>' +
            '<div class="block-two-col-text">' +
              '<div class="block-heading-render" style="font-size:16px;font-weight:700;color:' + block.headingColor + ';margin-bottom:8px;">' + escapeHtml(block.heading) + '</div>' +
              '<div class="block-text-render" style="font-size:13px;color:' + block.textColor + ';">' + block.text.replace(/\n/g,'<br>') + '</div>' +
            '</div></div>';

        case 'imgRightText':
          return '<div class="block-two-col">' +
            '<div class="block-two-col-text">' +
              '<div class="block-heading-render" style="font-size:16px;font-weight:700;color:' + block.headingColor + ';margin-bottom:8px;">' + escapeHtml(block.heading) + '</div>' +
              '<div class="block-text-render" style="font-size:13px;color:' + block.textColor + ';">' + block.text.replace(/\n/g,'<br>') + '</div>' +
            '</div>' +
            '<div class="block-two-col-img" style="width:' + block.imgWidth + ';">' +
              (block.src ? '<img src="' + escapeHtml(block.src) + '" alt="' + escapeHtml(block.alt) + '" style="width:100%;border-radius:8px;display:block;">' : '<div class="block-image-placeholder"><i class="fas fa-image"></i><span>Image URL</span></div>') +
            '</div></div>';

        default:
          return '<div style="color:#999;font-size:12px;">[Block: ' + block.type + ']</div>';
      }
    }

    function renderPriceListBlockHtml(block) {
      var html = '<div class="block-pricelist-title"><i class="fas fa-table-list"></i> ' + escapeHtml(block.title);
      if (block.city) html += ' <span style="color:var(--dash-text-secondary);font-weight:500;font-size:13px;">— ' + escapeHtml(block.city) + '</span>';
      html += '</div>';
      if (!block.rows || block.rows.length === 0) {
        html += '<div style="color:#94a3b8;font-size:12px;padding:8px 0;"><i class="fas fa-circle-notch fa-spin"></i> No data — select city & areas</div>';
      } else {
        html += '<table class="block-pricelist-table"><thead><tr><th>#</th><th>Area</th>';
        if (block.priceType === 'both' || block.priceType === 'residential') html += '<th>Res. (₹/sqft)</th>';
        if (block.priceType === 'both' || block.priceType === 'commercial') html += '<th>Com. (₹/sqft)</th>';
        html += '<th>Trend</th></tr></thead><tbody>';
        block.rows.forEach(function (row, i) {
          var trend = row.pct > 0 ? '<span class="pl-price-up">↑ ' + row.pct + '%</span>' : '<span class="pl-price-neutral">—</span>';
          html += '<tr><td style="color:#94a3b8;">' + (i+1) + '</td><td><strong>' + escapeHtml(row.area) + '</strong></td>';
          if (block.priceType === 'both' || block.priceType === 'residential') html += '<td>₹' + (row.res || '—') + '</td>';
          if (block.priceType === 'both' || block.priceType === 'commercial') html += '<td>₹' + (row.com || '—') + '</td>';
          html += '<td>' + trend + '</td></tr>';
        });
        html += '</tbody></table>';
      }
      return html;
    }

    /* ============================================================
       RENDER BLOCK TO EMAIL HTML (for final send / preview iframe)
       - Responsive using table-based layout
       ============================================================ */
    function renderBlockEmailHtml(block) {
      switch (block.type) {
        case 'heading':
          return '<h2 style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;font-size:' + block.fontSize + 'px;font-weight:' + block.fontWeight + ';color:' + block.color + ';text-align:' + block.align + ';margin:0 0 14px;line-height:1.3;">' + escapeHtml(block.text) + '</h2>';

        case 'text':
          return '<p style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;font-size:' + block.fontSize + 'px;color:' + block.color + ';text-align:' + block.align + ';margin:0 0 14px;line-height:1.7;">' + block.text.replace(/\n/g, '<br>') + '</p>';

        case 'image':
          if (!block.src) return '';
          var iAlign = block.align || 'center';
          var iMargin = iAlign === 'center' ? '0 auto' : (iAlign === 'right' ? '0 0 0 auto' : '0');
          return '<div style="text-align:' + iAlign + ';margin:0 0 14px;"><img src="' + escapeHtml(block.src) + '" alt="' + escapeHtml(block.alt) + '" style="display:block;max-width:100%;width:' + block.width + ';border-radius:' + block.borderRadius + 'px;margin:' + iMargin + ';" /></div>';

        case 'button':
          return '<div style="text-align:' + block.align + ';margin:18px 0;">' +
            '<a href="' + escapeHtml(block.url) + '" target="_blank" style="display:inline-block;padding:12px 28px;background:' + block.bgColor + ';color:' + block.textColor + ';border-radius:' + block.borderRadius + 'px;font-weight:700;font-size:14px;text-decoration:none;font-family:-apple-system,sans-serif;">' + escapeHtml(block.text) + '</a>' +
            '</div>';

        case 'divider':
          return '<div style="height:' + block.height + 'px;background:' + block.color + ';margin:16px 0;"></div>';

        case 'spacer':
          return '<div style="height:' + block.height + 'px;font-size:1px;line-height:' + block.height + 'px;">&nbsp;</div>';

        case 'social':
          var sHTML = '<div style="text-align:center;padding:12px 0;margin:0 0 14px;">';
          var si = [
            { key:'facebook', bg:'#1877f2', label:'F' },
            { key:'twitter',  bg:'#000000', label:'X' },
            { key:'instagram',bg:'#e1306c', label:'Ig' },
            { key:'youtube',  bg:'#ff0000', label:'Yt' }
          ];
          si.forEach(function(s) {
            if (block[s.key]) sHTML += '<a href="' + escapeHtml(block[s.key]) + '" target="_blank" style="display:inline-block;width:38px;height:38px;border-radius:50%;background:' + s.bg + ';text-align:center;line-height:38px;color:#fff;font-size:15px;font-weight:700;text-decoration:none;margin:0 4px;font-family:Arial,sans-serif;">' + s.label + '</a>';
          });
          sHTML += '</div>';
          return sHTML;

        case 'highlight':
          return '<div style="background:' + block.bgColor + ';border-left:4px solid ' + block.borderColor + ';padding:14px 16px;margin:0 0 14px;border-radius:0 6px 6px 0;font-size:13px;color:#1e293b;line-height:1.6;font-family:-apple-system,sans-serif;">' + escapeHtml(block.text) + '</div>';

        case 'pricelist':
          return renderPriceListEmailHtml(block);

        case 'imgLeftText':
        case 'imgRightText':
          return renderTwoColEmailHtml(block);

        default:
          return '';
      }
    }

    function renderTwoColEmailHtml(block) {
      var isLeft = block.type === 'imgLeftText';
      var imgCell = '<td style="width:' + (block.imgWidth || '40%') + ';vertical-align:middle;padding:0 ' + (isLeft ? '16px 0 0' : '0 0 0 16px') + ';">' +
        (block.src ? '<img src="' + escapeHtml(block.src) + '" alt="' + escapeHtml(block.alt) + '" style="width:100%;border-radius:8px;display:block;" />' : '') +
        '</td>';
      var textCell = '<td style="vertical-align:middle;padding:0;">' +
        '<h3 style="font-size:17px;font-weight:700;color:' + block.headingColor + ';margin:0 0 8px;font-family:-apple-system,sans-serif;">' + escapeHtml(block.heading) + '</h3>' +
        '<p style="font-size:13px;color:' + block.textColor + ';margin:0;line-height:1.6;font-family:-apple-system,sans-serif;">' + block.text.replace(/\n/g,'<br>') + '</p>' +
        '</td>';
      return '<!--[if mso]><table role="presentation" width="100%"><tr><![endif]-->' +
        '<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 16px;"><tr>' +
        (isLeft ? imgCell + textCell : textCell + imgCell) +
        '</tr></table>' +
        '<!--[if mso]></tr></table><![endif]-->';
    }

    function renderPriceListEmailHtml(block) {
      if (!block.rows || block.rows.length === 0) return '';
      var html = '<div style="margin:0 0 18px;">';
      html += '<h3 style="font-family:-apple-system,sans-serif;font-size:16px;font-weight:700;color:#18181b;margin:0 0 10px;">' + escapeHtml(block.title);
      if (block.city) html += ' — ' + escapeHtml(block.city);
      html += '</h3>';
      html += '<table style="width:100%;border-collapse:collapse;font-size:13px;font-family:-apple-system,sans-serif;">';
      html += '<thead><tr>';
      html += '<th style="background:#18181b;color:#fff;padding:9px 10px;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;">#</th>';
      html += '<th style="background:#18181b;color:#fff;padding:9px 10px;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;">Area</th>';
      if (block.priceType === 'both' || block.priceType === 'residential') html += '<th style="background:#18181b;color:#fff;padding:9px 10px;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;">Res. (₹/sqft)</th>';
      if (block.priceType === 'both' || block.priceType === 'commercial') html += '<th style="background:#18181b;color:#fff;padding:9px 10px;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;">Com. (₹/sqft)</th>';
      html += '<th style="background:#18181b;color:#fff;padding:9px 10px;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;">Trend</th>';
      html += '</tr></thead><tbody>';
      block.rows.forEach(function (row, i) {
        var bg = i % 2 === 0 ? '#ffffff' : '#f8fafc';
        var trend = row.pct > 0 ? '<span style="color:#16a34a;font-weight:600;">↑ ' + row.pct + '%</span>' : '<span style="color:#94a3b8;">—</span>';
        html += '<tr>';
        html += '<td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;background:' + bg + ';color:#94a3b8;">' + (i+1) + '</td>';
        html += '<td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;background:' + bg + ';font-weight:600;">' + escapeHtml(row.area) + '</td>';
        if (block.priceType === 'both' || block.priceType === 'residential') html += '<td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;background:' + bg + ';">₹' + (row.res || '—') + '</td>';
        if (block.priceType === 'both' || block.priceType === 'commercial') html += '<td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;background:' + bg + ';">₹' + (row.com || '—') + '</td>';
        html += '<td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;background:' + bg + ';">' + trend + '</td>';
        html += '</tr>';
      });
      html += '</tbody></table></div>';
      return html;
    }

    /* ============================================================
       BUILD CANVAS DOM ELEMENT FOR A BLOCK
       ============================================================ */
    function buildBlockElement(block) {
      var el = document.createElement('div');
      el.className = 'email-block';
      el.dataset.id = block.id;
      el.setAttribute('draggable', 'true');

      el.innerHTML =
        '<div class="block-drag-handle"><i class="fas fa-grip-vertical"></i></div>' +
        '<div class="block-type-tag">' + block.type + '</div>' +
        '<div class="block-controls">' +
          '<button class="block-ctrl-btn" data-action="moveup" title="Move up"><i class="fas fa-chevron-up"></i></button>' +
          '<button class="block-ctrl-btn" data-action="movedown" title="Move down"><i class="fas fa-chevron-down"></i></button>' +
          '<button class="block-ctrl-btn" data-action="duplicate" title="Duplicate"><i class="fas fa-copy"></i></button>' +
          '<button class="block-ctrl-btn danger" data-action="delete" title="Delete"><i class="fas fa-trash"></i></button>' +
        '</div>' +
        '<div class="block-content">' + renderBlockHtml(block) + '</div>';

      el.addEventListener('click', function (e) {
        if (e.target.closest('.block-ctrl-btn')) return;
        selectBlock(block.id);
      });

      el.querySelectorAll('.block-ctrl-btn').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          handleBlockAction(btn.getAttribute('data-action'), block.id);
        });
      });

      // Canvas reorder drag
      el.addEventListener('dragstart', function (e) {
        dragSourceId = block.id;
        paletteType = null;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', block.id);
        setTimeout(function () { el.classList.add('drag-source-active'); }, 10);
      });
      el.addEventListener('dragend', function () {
        el.classList.remove('drag-source-active');
        dragSourceId = null;
        clearDropTargets();
      });
      el.addEventListener('dragover', function (e) {
        e.preventDefault();
        e.stopPropagation();
        clearDropTargets();
        var rect = el.getBoundingClientRect();
        if (e.clientY < rect.top + rect.height / 2) el.classList.add('drop-target-above');
        else el.classList.add('drop-target-below');
      });
      el.addEventListener('drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var above = e.clientY < el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
        var targetIdx = blocks.findIndex(function (b) { return b.id === block.id; });

        if (paletteType) {
          var nb = createBlock(paletteType);
          blocks.splice(targetIdx + (above ? 0 : 1), 0, nb); renderCanvas(); selectBlock(nb.id);
          paletteType = null;
        } else if (dragSourceId && dragSourceId !== block.id) {
          var srcIdx = blocks.findIndex(function (b) { return b.id === dragSourceId; });
          var mb = blocks.splice(srcIdx, 1)[0];
          var newTgt = blocks.findIndex(function (b) { return b.id === block.id; });
          blocks.splice(newTgt + (above ? 0 : 1), 0, mb);
          renderCanvas();
          selectBlock(mb.id);
        }
        clearDropTargets();
        dragSourceId = null;
        paletteType = null;
      });

      return el;
    }

    function clearDropTargets() {
      document.querySelectorAll('.drop-target-above, .drop-target-below').forEach(function (el) {
        el.classList.remove('drop-target-above', 'drop-target-below');
      });
    }

    /* ============================================================
       RENDER CANVAS
       ============================================================ */
    function renderCanvas() {
      emailCanvas.innerHTML = '';
      var badge = document.getElementById('blockCountBadge');
      if (badge) badge.textContent = blocks.length + ' block' + (blocks.length !== 1 ? 's' : '');

      if (blocks.length === 0) {
        emailCanvas.appendChild(canvasEmptyHint);
        canvasEmptyHint.style.display = 'flex';
      } else {
        canvasEmptyHint.style.display = 'none';
        blocks.forEach(function (block) { emailCanvas.appendChild(buildBlockElement(block)); });
      }
      if (previewVisible) updatePreview();
    }

    /* ============================================================
       CANVAS DROP ZONE (empty area drop)
       ============================================================ */
    emailCanvas.addEventListener('dragover', function (e) {
      e.preventDefault();
      if (!e.target.closest('.email-block')) emailCanvas.classList.add('drag-over');
    });
    emailCanvas.addEventListener('dragleave', function (e) {
      if (!emailCanvas.contains(e.relatedTarget)) emailCanvas.classList.remove('drag-over');
    });
    emailCanvas.addEventListener('drop', function (e) {
      e.preventDefault();
      emailCanvas.classList.remove('drag-over');
      if (e.target.closest('.email-block')) return;
      if (paletteType) {
        var nb = createBlock(paletteType);
        blocks.push(nb); renderCanvas(); selectBlock(nb.id);
        paletteType = null;
      }
    });

    /* ============================================================
       PALETTE DRAG — uses .pblock class (fixed!)
       ============================================================ */
    document.querySelectorAll('.pblock[data-block-type]').forEach(function (pb) {
      pb.setAttribute('draggable', 'true');
      pb.addEventListener('dragstart', function (e) {
        paletteType = pb.getAttribute('data-block-type');
        dragSourceId = null;
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('text/plain', paletteType);
        pb.classList.add('dragging');
      });
      pb.addEventListener('dragend', function () {
        pb.classList.remove('dragging');
        // Don't null paletteType here — let drop handler read it first
      });
      // Click to add (alternative to drag)
      pb.addEventListener('click', function () {
        var type = pb.getAttribute('data-block-type');
        var nb = createBlock(type);
        blocks.push(nb); renderCanvas(); selectBlock(nb.id);
      });
    });

    /* ============================================================
       BLOCK ACTIONS
       ============================================================ */
    function handleBlockAction(action, id) {
      var idx = blocks.findIndex(function (b) { return b.id === id; });
      if (idx < 0) return;

      if (action === 'delete') {
        blocks.splice(idx, 1);
        if (selectedBlockId === id) { selectedBlockId = null; renderInspector(null); }
        renderCanvas(); return;
      }
      if (action === 'moveup' && idx > 0) {
        var t = blocks[idx-1]; blocks[idx-1] = blocks[idx]; blocks[idx] = t;
        renderCanvas(); selectBlock(id); return;
      }
      if (action === 'movedown' && idx < blocks.length - 1) {
        var t2 = blocks[idx+1]; blocks[idx+1] = blocks[idx]; blocks[idx] = t2;
        renderCanvas(); selectBlock(id); return;
      }
      if (action === 'duplicate') {
        var clone = JSON.parse(JSON.stringify(blocks[idx]));
        clone.id = uid();
        blocks.splice(idx + 1, 0, clone);
        renderCanvas(); selectBlock(clone.id); return;
      }
    }

    /* ============================================================
       SELECT BLOCK
       ============================================================ */
    function selectBlock(id) {
      selectedBlockId = id;
      document.querySelectorAll('.email-block').forEach(function (el) {
        el.classList.toggle('selected', el.dataset.id === id);
      });
      var block = blocks.find(function (b) { return b.id === id; });
      renderInspector(block);
    }

    /* ============================================================
       INSPECTOR
       ============================================================ */
    function renderInspector(block) {
      if (!block) {
        if (inspectorHint) inspectorHint.textContent = 'Click a block';
        inspectorBody.innerHTML = '<div class="insp-empty"><i class="fas fa-cursor"></i><p>Click any block on the canvas to configure it</p></div>';
        return;
      }
      if (inspectorHint) inspectorHint.textContent = block.type;
      var html = '';

      switch (block.type) {
        case 'heading':
          html = tf('Text', 'text', block.text, true) +
                 inRow([sel('Size', 'fontSize', block.fontSize, [['16','16px'],['20','20px'],['24','24px'],['28','28px'],['32','32px'],['38','38px']]),
                         sel('Weight', 'fontWeight', block.fontWeight, [['400','Normal'],['600','Semi'],['700','Bold'],['800','Extra Bold']])]) +
                 cf('Color', 'color', block.color) +
                 sel('Align', 'align', block.align, [['left','Left'],['center','Center'],['right','Right']]);
          break;

        case 'text':
          html = ta('Content', 'text', block.text) +
                 inRow([sel('Size', 'fontSize', block.fontSize, [['12','12px'],['13','13px'],['14','14px'],['16','16px'],['18','18px']]),
                         sel('Align', 'align', block.align, [['left','Left'],['center','Center'],['right','Right']])]) +
                 cf('Text Color', 'color', block.color);
          break;

        case 'image':
          html = tf('Image URL', 'src', block.src || '') +
                 tf('Alt Text', 'alt', block.alt || '') +
                 inRow([sel('Width', 'width', block.width, [['100%','Full Width'],['80%','80%'],['60%','60%'],['50%','50%'],['40%','40%']]),
                         sel('Radius', 'borderRadius', block.borderRadius, [['0','None'],['4','Small'],['8','Medium'],['12','Large'],['20','XL'],['50%','Circle']])]) +
                 sel('Align', 'align', block.align || 'center', [['left','Left'],['center','Center'],['right','Right']]);
          break;

        case 'button':
          html = tf('Button Text', 'text', block.text) +
                 tf('Link URL', 'url', block.url || '') +
                 inRow([cf('BG Color', 'bgColor', block.bgColor), cf('Text Color', 'textColor', block.textColor)]) +
                 inRow([sel('Align', 'align', block.align, [['left','Left'],['center','Center'],['right','Right']]),
                         sel('Radius', 'borderRadius', block.borderRadius, [['0','None'],['4','Sm'],['6','Md'],['12','Lg'],['50','Pill']])]);
          break;

        case 'divider':
          html = cf('Line Color', 'color', block.color) + sel('Thickness', 'height', block.height, [['1','1px'],['2','2px'],['3','3px']]);
          break;

        case 'spacer':
          html = '<div class="insp-field"><label>Height (px)</label><input type="range" class="insp-range" data-prop="height" min="8" max="80" step="4" value="' + block.height + '"><div class="insp-range-value">' + block.height + 'px</div></div>';
          break;

        case 'social':
          html = tf('Facebook URL', 'facebook', block.facebook || '') + tf('Twitter/X URL', 'twitter', block.twitter || '') + tf('Instagram URL', 'instagram', block.instagram || '') + tf('YouTube URL', 'youtube', block.youtube || '');
          break;

        case 'highlight':
          html = ta('Text', 'text', block.text) + inRow([cf('Background', 'bgColor', block.bgColor), cf('Border Color', 'borderColor', block.borderColor)]);
          break;

        case 'pricelist':
          html = tf('Block Title', 'title', block.title) +
                 '<div class="insp-field"><label>City / Areas</label><div style="font-size:12px;color:var(--dash-text-secondary);background:var(--dash-border-light);padding:8px 10px;border-radius:6px;">' + (block.city ? block.city + ' — ' + (block.rows ? block.rows.length : 0) + ' areas' : 'No city selected') + '</div></div>' +
                 sel('Price Type', 'priceType', block.priceType, [['residential','Residential'],['commercial','Commercial'],['both','Both']]) +
                 '<div class="insp-field"><button class="btn-load-tmpl" id="btnReloadPricelist" style="width:100%;margin-top:4px;"><i class="fas fa-rotate-right"></i> Change City / Areas</button></div>';
          break;

        case 'imgLeftText':
        case 'imgRightText':
          html = tf('Image URL', 'src', block.src || '') +
                 tf('Alt Text', 'alt', block.alt || '') +
                 sel('Image Width', 'imgWidth', block.imgWidth || '40%', [['30%','30%'],['35%','35%'],['40%','40%'],['45%','45%'],['50%','50%']]) +
                 tf('Heading', 'heading', block.heading || '') +
                 ta('Body Text', 'text', block.text || '') +
                 inRow([cf('Heading Color', 'headingColor', block.headingColor), cf('Text Color', 'textColor', block.textColor)]);
          break;
      }

      inspectorBody.innerHTML = html;
      bindInspectorInputs(block);

      var reloadBtn = document.getElementById('btnReloadPricelist');
      if (reloadBtn) reloadBtn.addEventListener('click', function () { openPricelistModal(block, null, true); });
    }

    /* Inspector field builder helpers */
    function tf(label, prop, value, wide) {
      return '<div class="insp-field"><label>' + label + '</label><input type="text" class="insp-input" data-prop="' + prop + '" value="' + escapeHtml(String(value || '')) + '"' + (wide ? ' style="width:100%;"' : '') + '></div>';
    }
    function ta(label, prop, value) {
      return '<div class="insp-field"><label>' + label + '</label><textarea class="insp-textarea" data-prop="' + prop + '">' + escapeHtml(String(value || '')) + '</textarea></div>';
    }
    function sel(label, prop, value, options) {
      var opts = options.map(function (o) { return '<option value="' + o[0] + '"' + (String(value) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
      return '<div class="insp-field"><label>' + label + '</label><select class="insp-select" data-prop="' + prop + '">' + opts + '</select></div>';
    }
    function cf(label, prop, value) {
      return '<div class="insp-field"><label>' + label + '</label><div class="insp-color-row"><input type="color" class="insp-color-input" data-prop="' + prop + '" value="' + (value || '#000000') + '"><input type="text" class="insp-input" data-prop="' + prop + '" value="' + escapeHtml(String(value || '')) + '" style="flex:1;"></div></div>';
    }
    function inRow(fields) {
      return '<div class="insp-row">' + fields.join('') + '</div>';
    }

    function bindInspectorInputs(block) {
      inspectorBody.querySelectorAll('[data-prop]').forEach(function (input) {
        var handler = function () {
          var prop = input.getAttribute('data-prop');
          var val = input.type === 'checkbox' ? input.checked : input.value;
          block[prop] = val;
          // Sync color text ↔ picker
          if (input.type === 'color') {
            inspectorBody.querySelectorAll('input[type="text"][data-prop="' + prop + '"]').forEach(function (ti) { ti.value = val; });
          } else if (input.type === 'text') {
            var cp = inspectorBody.querySelector('input[type="color"][data-prop="' + prop + '"]');
            if (cp && val.match(/^#[0-9a-fA-F]{3,6}$/)) cp.value = val;
          }
          if (input.type === 'range') {
            var rl = input.nextElementSibling;
            if (rl) rl.textContent = val + 'px';
          }
          // Re-render block preview
          var blockEl = emailCanvas.querySelector('[data-id="' + block.id + '"]');
          if (blockEl) { var ce = blockEl.querySelector('.block-content'); if (ce) ce.innerHTML = renderBlockHtml(block); }
          if (previewVisible) updatePreview();
        };
        input.addEventListener('input', handler);
        input.addEventListener('change', handler);
      });
    }

    /* ============================================================
       LIVE PREVIEW — responsive email HTML with white header + brand orange
       ============================================================ */
    function updatePreview() {
      if (!previewIframe) return;
      var subject = subjectInput ? (subjectInput.value.trim() || '[No Subject]') : '[No Subject]';
      if (previewSubject) previewSubject.textContent = 'Subject: ' + subject;
      previewIframe.srcdoc = buildEmailWrapper(blocks.map(function (b) { return renderBlockEmailHtml(b); }).join('\n'));
    }

    function buildEmailWrapper(bodyHtml) {
      var logo = brandSettings.site_logo;
      var siteName = escapeHtml(brandSettings.site_name);
      var siteUrl  = escapeHtml(brandSettings.site_url);
      return '<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml"><head>' +
        '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">' +
        '<meta http-equiv="X-UA-Compatible" content="IE=edge">' +
        '<style>' +
        'body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}' +
        'table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}' +
        'img{-ms-interpolation-mode:bicubic;border:0;height:auto;line-height:100%;outline:none;text-decoration:none;}' +
        'body{margin:0!important;padding:0!important;background:#f4f4f4;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;}' +
        '.email-wrap{max-width:600px;margin:0 auto;}' +
        '.email-header{background:#ffffff;padding:24px 32px;text-align:center;border-bottom:3px solid ' + BRAND_ACCENT + ';}' +
        '.email-header img{max-height:48px;display:block;margin:0 auto;}' +
        '.email-body{background:#ffffff;padding:32px;}' +
        '.email-footer{background:#f8fafc;padding:20px 32px;text-align:center;font-size:11px;color:#94a3b8;border-top:1px solid #e2e8f0;}' +
        '.email-footer a{color:#94a3b8;text-decoration:underline;}' +
        '@media only screen and (max-width:620px){' +
        '.email-wrap{width:100%!important;}' +
        '.email-body{padding:20px 16px!important;}' +
        '.email-header{padding:18px 16px!important;}' +
        'td[class="mobile-stack"]{display:block!important;width:100%!important;text-align:center!important;padding:8px 0!important;}' +
        'img{max-width:100%!important;}' +
        '}' +
        '</style></head><body>' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:20px 0;">' +
        '<tr><td align="center">' +
        '<div class="email-wrap">' +
        '<div class="email-header"><img src="' + logo + '" alt="' + siteName + '"></div>' +
        '<div class="email-body">' + bodyHtml + '</div>' +
        '<div class="email-footer">Sent by ' + siteName + '. You receive this because you subscribed to property updates.<br><a href="' + siteUrl + '" target="_blank">Visit Website</a> &bull; <a href="#">Unsubscribe</a></div>' +
        '</div>' +
        '</td></tr></table>' +
        '</body></html>';
    }

    function buildFinalEmailHtml(subject) {
      // Returns ONLY the inner blocks HTML — backend wrapEmailTemplate() adds header/footer
      return blocks.map(function (b) { return renderBlockEmailHtml(b); }).join('\n');
    }

    /* ============================================================
       CITY PRICE LIST MODAL
       ============================================================ */
    var pricelistModal        = document.getElementById('pricelistModal');
    var plCitySelect          = document.getElementById('plCitySelect');
    var plAreaWrap            = document.getElementById('plAreaFieldWrap');
    var plAreaBoxes           = document.getElementById('plAreaCheckboxes');
    var plSelectedCount       = document.getElementById('plSelectedCount');
    var plBlockTitle          = document.getElementById('plBlockTitle');
    var plPriceType           = document.getElementById('plPriceType');
    var pendingPricelistBlock = null;
    var pendingPricelistInsertIdx = null;
    var pendingPricelistIsEdit = false;

    function openPricelistModal(block, insertIdx, isEdit) {
      pendingPricelistBlock = block;
      pendingPricelistInsertIdx = insertIdx;
      pendingPricelistIsEdit = !!isEdit;
      plBlockTitle.value  = block.title || 'Best Investment Areas';
      plPriceType.value   = block.priceType || 'residential';
      plAreaWrap.style.display = 'none';
      plAreaBoxes.innerHTML = '<div class="area-loading"><i class="fas fa-circle-notch fa-spin"></i> Loading areas...</div>';
      plSelectedCount.textContent = '0 selected';
      pricelistModal.style.display = 'flex';

      plCitySelect.innerHTML = '<option value="">Loading cities...</option>';
      fetch('/api/pricelist?cities=true')
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data.success && data.cities) {
            plCitySelect.innerHTML = '<option value="">— Select a City —</option>';
            data.cities.forEach(function (city) {
              var opt = document.createElement('option');
              opt.value = city; opt.textContent = city;
              if (city === block.city) opt.selected = true;
              plCitySelect.appendChild(opt);
            });
            if (block.city) loadAreaCheckboxes(block.city, block.areas || []);
          }
        })
        .catch(function () { plCitySelect.innerHTML = '<option value="">Failed to load cities</option>'; });
    }

    plCitySelect.addEventListener('change', function () {
      if (plCitySelect.value) { plAreaWrap.style.display = 'block'; loadAreaCheckboxes(plCitySelect.value, []); }
      else plAreaWrap.style.display = 'none';
    });

    function loadAreaCheckboxes(city, preSelected) {
      plAreaBoxes.innerHTML = '<div class="area-loading"><i class="fas fa-circle-notch fa-spin"></i> Loading areas...</div>';
      plAreaWrap.style.display = 'block';
      fetch('/api/pricelist?city=' + encodeURIComponent(city) + '&limit=50&status=published')
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (!data.success || !data.areas || data.areas.length === 0) {
            plAreaBoxes.innerHTML = '<div class="area-loading">No areas found for ' + escapeHtml(city) + '</div>'; return;
          }
          plAreaBoxes.innerHTML = '';
          data.areas.forEach(function (area) {
            var isChecked = preSelected.indexOf(area.area_name) !== -1;
            var item = document.createElement('label');
            item.className = 'area-checkbox-item' + (isChecked ? ' checked' : '');
            item.innerHTML = '<input type="checkbox" value="' + escapeHtml(area.area_name) + '" data-res="' + (area.res_avg_buy_price || 0) + '" data-com="' + (area.com_avg_buy_price || 0) + '" data-pct="' + (area.res_pct_increase || 0) + '"' + (isChecked ? ' checked' : '') + '> ' + escapeHtml(area.area_name);
            item.querySelector('input').addEventListener('change', function () {
              item.classList.toggle('checked', this.checked);
              updatePlSelectedCount();
            });
            plAreaBoxes.appendChild(item);
          });
          updatePlSelectedCount();
        })
        .catch(function () { plAreaBoxes.innerHTML = '<div class="area-loading">Failed to load areas.</div>'; });
    }

    function updatePlSelectedCount() {
      var count = plAreaBoxes.querySelectorAll('input[type="checkbox"]:checked').length;
      plSelectedCount.textContent = count + ' area' + (count !== 1 ? 's' : '') + ' selected';
      plSelectedCount.style.color = count < 6 ? '#ef4444' : '#16a34a';
    }

    document.getElementById('closePricelistModal').addEventListener('click', function () { pricelistModal.style.display = 'none'; });
    document.getElementById('cancelPricelistModal').addEventListener('click', function () { pricelistModal.style.display = 'none'; });

    document.getElementById('confirmPricelistInsert').addEventListener('click', function () {
      var city = plCitySelect.value;
      if (!city) { showToast('Please select a city.', 'error'); return; }
      var checked = plAreaBoxes.querySelectorAll('input[type="checkbox"]:checked');
      if (checked.length < 6) { showToast('Please select at least 6 areas.', 'error'); return; }
      if (checked.length > 10) { showToast('Maximum 10 areas allowed.', 'error'); return; }
      var selectedAreas = [], rows = [];
      checked.forEach(function (cb) {
        selectedAreas.push(cb.value);
        rows.push({ area: cb.value, res: parseInt(cb.getAttribute('data-res')) || 0, com: parseInt(cb.getAttribute('data-com')) || 0, pct: parseFloat(cb.getAttribute('data-pct')) || 0 });
      });
      pendingPricelistBlock.city  = city;
      pendingPricelistBlock.title = plBlockTitle.value || 'Best Investment Areas';
      pendingPricelistBlock.priceType = plPriceType.value;
      pendingPricelistBlock.areas = selectedAreas;
      pendingPricelistBlock.rows  = rows;
      pricelistModal.style.display = 'none';
      if (pendingPricelistIsEdit) {
        renderCanvas(); selectBlock(pendingPricelistBlock.id);
      } else {
        var at = pendingPricelistInsertIdx !== null ? pendingPricelistInsertIdx : blocks.length;
        blocks.splice(at, 0, pendingPricelistBlock);
        renderCanvas(); selectBlock(pendingPricelistBlock.id);
      }
    });

    /* ============================================================
       SAVE TEMPLATE MODAL
       ============================================================ */
    var saveTemplateModal = document.getElementById('saveTemplateModal');

    document.getElementById('btnSaveTemplate').addEventListener('click', function () {
      if (blocks.length === 0) { showToast('Add some blocks to the canvas first.', 'error'); return; }
      document.getElementById('templateName').value = '';
      saveTemplateModal.style.display = 'flex';
    });

    document.getElementById('closeSaveTemplateModal').addEventListener('click', function () { saveTemplateModal.style.display = 'none'; });
    document.getElementById('cancelSaveTemplate').addEventListener('click', function () { saveTemplateModal.style.display = 'none'; });

    document.getElementById('confirmSaveTemplate').addEventListener('click', function () {
      var name = document.getElementById('templateName').value.trim();
      var category = document.getElementById('templateCategory').value;
      if (!name) { showToast('Template name is required.', 'error'); return; }
      var subject = subjectInput ? subjectInput.value.trim() : '';
      var html = buildEmailWrapper(buildFinalEmailHtml(subject || 'Template Preview'));
      var templateData = {
        id: 'tmpl_' + Date.now(), name: name, category: category, subject: subject,
        blocks: JSON.stringify(blocks), html: html, created_at: new Date().toISOString()
      };
      var saved = JSON.parse(localStorage.getItem('comm_templates') || '[]');
      saved.unshift(templateData);
      localStorage.setItem('comm_templates', JSON.stringify(saved));
      // Try backend save
      var apiBase = (typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL) ? CONFIG.API_BASE_URL : '';
      fetch(apiBase + '/api/campaigns/email/send', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_template', name: name, category: category, subject: subject, blocks: JSON.stringify(blocks), html: html })
      }).then(function(r){ return r.json(); }).then(function(data){
        if (data.success) showToast('Template "' + name + '" saved to database!', 'success');
      }).catch(function () {});
      saveTemplateModal.style.display = 'none';
      showToast('Template "' + name + '" saved!', 'success');
      loadTemplateSelector();
    });

    /* ============================================================
       TEMPLATE SELECTOR (palette dropdown)
       ============================================================ */
    function loadTemplateSelector() {
      var saved = JSON.parse(localStorage.getItem('comm_templates') || '[]');
      templateLoadSelect.innerHTML = '<option value="">— My Templates —</option>';
      saved.forEach(function (t) {
        var opt = document.createElement('option');
        opt.value = t.id; opt.textContent = t.name;
        templateLoadSelect.appendChild(opt);
      });
    }

    document.getElementById('btnLoadTemplate').addEventListener('click', function () {
      var id = templateLoadSelect.value;
      if (!id) { showToast('Select a template first.', 'error'); return; }
      var saved = JSON.parse(localStorage.getItem('comm_templates') || '[]');
      var tmpl = saved.find(function (t) { return t.id === id; });
      if (!tmpl) { showToast('Template not found.', 'error'); return; }
      if (blocks.length > 0 && !confirm('This will replace the current canvas. Continue?')) return;
      blocks = JSON.parse(tmpl.blocks || '[]');
      blocks.forEach(function (b) { b.id = uid(); });
      if (tmpl.subject && subjectInput) subjectInput.value = tmpl.subject;
      selectedBlockId = null; renderInspector(null); renderCanvas();
      showToast('Template "' + tmpl.name + '" loaded!', 'success');
    });

    /* ============================================================
       TEMPLATES TAB
       ============================================================ */
    function loadTemplatesTab() {
      var saved = JSON.parse(localStorage.getItem('comm_templates') || '[]');
      if (templateCountEl) templateCountEl.textContent = saved.length + ' template' + (saved.length !== 1 ? 's' : '');
      if (saved.length === 0) {
        templatesGrid.innerHTML = '<div class="templates-empty"><i class="fas fa-layer-group"></i><p>No saved templates yet. Build an email and click "Save".</p></div>';
        return;
      }
      templatesGrid.innerHTML = '';
      saved.forEach(function (tmpl) {
        var card = document.createElement('div');
        card.className = 'template-card';
        var iframeSrc = tmpl.html ? 'data:text/html;charset=utf-8,' + encodeURIComponent(tmpl.html) : '';
        var catLabel = { general:'Newsletter', property:'Property', alert:'Alert', pricelist:'Price Report', promo:'Promo' }[tmpl.category] || 'General';
        var dateStr = tmpl.created_at ? new Date(tmpl.created_at).toLocaleDateString(undefined, { year:'numeric', month:'short', day:'numeric' }) : '—';
        card.innerHTML =
          '<div class="template-card-preview">' +
            (tmpl.html ? '<iframe src="' + iframeSrc + '" sandbox="allow-same-origin"></iframe>' : '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#cbd5e1;"><i class="fas fa-envelope" style="font-size:28px;"></i></div>') +
            '<div class="tmpl-cat-tag">' + escapeHtml(catLabel) + '</div>' +
          '</div>' +
          '<div class="template-card-body">' +
            '<div class="template-card-name">' + escapeHtml(tmpl.name) + '</div>' +
            '<div class="template-card-date"><i class="fas fa-calendar" style="font-size:10px;"></i> ' + dateStr + '</div>' +
          '</div>' +
          '<div class="template-card-footer">' +
            '<button class="tmpl-use-btn"><i class="fas fa-wand-magic-sparkles"></i> Use Template</button>' +
            '<button class="tmpl-del-btn" title="Delete"><i class="fas fa-trash"></i></button>' +
          '</div>';
        card.querySelector('.tmpl-use-btn').addEventListener('click', function () {
          if (blocks.length > 0 && !confirm('Replace current canvas with this template?')) return;
          blocks = JSON.parse(tmpl.blocks || '[]');
          blocks.forEach(function (b) { b.id = uid(); });
          if (tmpl.subject && subjectInput) subjectInput.value = tmpl.subject;
          selectedBlockId = null; renderInspector(null); renderCanvas();
          var bt = document.querySelector('.studio-tab[data-tab="builder"]');
          if (bt) bt.click();
          showToast('Template "' + tmpl.name + '" loaded!', 'success');
        });
        card.querySelector('.tmpl-del-btn').addEventListener('click', function () {
          if (!confirm('Delete this template permanently?')) return;
          var sv = JSON.parse(localStorage.getItem('comm_templates') || '[]');
          localStorage.setItem('comm_templates', JSON.stringify(sv.filter(function (t) { return t.id !== tmpl.id; })));
          card.remove();
          loadTemplateSelector();
          if (templateCountEl) {
            var remaining = parseInt(templateCountEl.textContent) - 1;
            templateCountEl.textContent = remaining + ' template' + (remaining !== 1 ? 's' : '');
          }
          showToast('Template deleted.', 'info');
        });
        templatesGrid.appendChild(card);
      });
    }

    /* ============================================================
       SEND CAMPAIGN
       ============================================================ */
    document.getElementById('btnSendCampaign').addEventListener('click', function () {
      var subject  = subjectInput ? subjectInput.value.trim() : '';
      var audience = audienceSelect ? audienceSelect.value : 'all';
      var htmlBody = buildFinalEmailHtml(subject);
      if (!subject) { showToast('Subject line is required.', 'error'); if (subjectInput) subjectInput.focus(); return; }
      if (blocks.length === 0) { showToast('Add at least one block to the canvas.', 'error'); return; }
      if (audience === 'individual') {
        var email = individualInput ? individualInput.value.trim() : '';
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast('Please enter a valid recipient email.', 'error'); if (individualInput) individualInput.focus(); return; }
        if (!confirm('Send this email to ' + email + '?\n\nSubject: "' + subject + '"')) return;
        dispatchSend({ subject: subject, audience: 'individual', individualEmail: email, htmlBody: htmlBody });
      } else {
        var al = audienceSelect.options[audienceSelect.selectedIndex].text;
        if (!confirm('Send campaign?\n\nSubject: "' + subject + '"\nAudience: ' + al)) return;
        dispatchSend({ subject: subject, audience: audience, htmlBody: htmlBody });
      }
    });

    function dispatchSend(payload) {
      var btn = document.getElementById('btnSendCampaign');
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Sending...';
      // Ensure action is set for the backend router
      var sendPayload = Object.assign({ action: 'blast' }, payload);
      var apiBase = (typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL) ? CONFIG.API_BASE_URL : '';
      fetch(apiBase + '/api/campaigns/email/send', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sendPayload)
      })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send Campaign';
          if (data.success) { showToast((data.message || 'Campaign sent! ' + (data.sent_count || 0) + ' delivered.'), 'success'); loadCampaignLogs(); }
          else showToast('Error: ' + (data.error || 'Unknown error'), 'error');
        })
        .catch(function () {
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send Campaign';
          showToast('Could not reach the email API. Check your session.', 'error');
        });
    }

    /* ============================================================
       TEST EMAIL MODAL
       ============================================================ */
    var testEmailModal = document.getElementById('testEmailModal');

    document.getElementById('btnTestEmail').addEventListener('click', function () {
      if (blocks.length === 0) { showToast('Add some blocks to the canvas first.', 'error'); return; }
      document.getElementById('testEmailAddress').value = '';
      document.getElementById('testEmailSubject').value = '';
      testEmailModal.style.display = 'flex';
    });

    document.getElementById('closeTestEmailModal').addEventListener('click', function () { testEmailModal.style.display = 'none'; });
    document.getElementById('cancelTestEmail').addEventListener('click', function () { testEmailModal.style.display = 'none'; });

    document.getElementById('confirmTestEmail').addEventListener('click', function () {
      var testAddr = document.getElementById('testEmailAddress').value.trim();
      var testSubjectPrefix = document.getElementById('testEmailSubject').value.trim();
      if (!testAddr || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testAddr)) { showToast('Please enter a valid test email address.', 'error'); return; }
      var campaignSub = subjectInput ? subjectInput.value.trim() : '';
      var testSubject = testSubjectPrefix || ('[TEST] ' + (campaignSub || 'Email Preview'));
      var btn = document.getElementById('confirmTestEmail');
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Sending...';
      var htmlBody = buildFinalEmailHtml(testSubject);
      var apiBase = (typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL) ? CONFIG.API_BASE_URL : '';
      fetch(apiBase + '/api/campaigns/email/send', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send_test', email: testAddr, subject: testSubject, htmlBody: htmlBody })
      })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-flask"></i> Send Test';
          testEmailModal.style.display = 'none';
          if (data.success) showToast('Test email sent to ' + testAddr + '!', 'success');
          else showToast('Failed: ' + (data.error || 'Unknown'), 'error');
        })
        .catch(function () {
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-flask"></i> Send Test';
          showToast('Could not reach email API. Check your session.', 'error');
        });
    });

    /* ============================================================
       OPEN TEMPLATES BUTTON
       ============================================================ */
    document.getElementById('btnOpenTemplates').addEventListener('click', function () {
      var t = document.querySelector('.studio-tab[data-tab="templates"]');
      if (t) t.click();
    });

    /* ============================================================
       CAMPAIGN LOGS
       ============================================================ */
    function loadCampaignLogs() {
      if (!logsTbody) return;
      logsTbody.innerHTML = '<tr><td colspan="5" class="log-loading"><i class="fas fa-circle-notch fa-spin"></i> Fetching logs...</td></tr>';
      var apiBase = (typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL) ? CONFIG.API_BASE_URL : '';
      fetchWithRetry(apiBase + '/api/campaigns/email', { credentials: 'include' })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (!data.success) { logsTbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:30px;color:var(--dash-text-secondary);">' + (data.error || 'Failed to load logs.') + '</td></tr>'; return; }
          var logs = data.logs || [];
          if (logs.length === 0) { logsTbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:40px;color:var(--dash-text-secondary);">No campaigns sent yet.</td></tr>'; return; }
          logsTbody.innerHTML = '';
          logs.forEach(function (log) {
            var tr = document.createElement('tr');
            var status = log.status || 'completed';
            tr.innerHTML =
              '<td>' + escapeHtml(log.subject || '—') + '</td>' +
              '<td>' + escapeHtml(log.audience || 'All') + '</td>' +
              '<td>' + (log.recipients || '—') + '</td>' +
              '<td><span class="badge-status ' + status + '">' + status.toUpperCase() + '</span></td>' +
              '<td>' + (log.sent_at ? new Date(log.sent_at).toLocaleString() : '—') + '</td>';
            logsTbody.appendChild(tr);
          });
        })
        .catch(function () { logsTbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:30px;color:#ef4444;">Could not load campaign logs.</td></tr>'; });
    }

    /* ============================================================
       BRAND CONFIG
       ============================================================ */
    function fetchBrandConfig() {
      var apiBase = (typeof CONFIG !== 'undefined' && CONFIG.API_BASE_URL) ? CONFIG.API_BASE_URL : '';
      fetchWithRetry(apiBase + '/api/config')
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data && data.success && data.settings) {
            var s = data.settings;
            brandSettings.site_name = s.site_name || '7 Days Creation';
            brandSettings.site_url  = s.site_url  || 'https://7dayscreation.com';
            brandSettings.site_logo = s.site_logo || '';
          }
        })
        .catch(function () {});
    }

    /* ============================================================
       MODAL BACKDROP CLOSE
       ============================================================ */
    [pricelistModal, saveTemplateModal, testEmailModal].forEach(function (modal) {
      if (modal) modal.addEventListener('click', function (e) { if (e.target === modal) modal.style.display = 'none'; });
    });

    /* ============================================================
       INIT
       ============================================================ */
    fetchBrandConfig();
    loadCampaignLogs();
    loadTemplateSelector();
    renderCanvas();
    document.body.style.visibility = 'visible';

  });
})();
