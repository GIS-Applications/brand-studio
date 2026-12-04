/* ============================================================================
   GIS BRAND & PRINT STUDIO V2 - MOTEUR APPLICATIF COMPLET
   General Investment Services (GIS) - Kinshasa, RDC
   Architecture hybride : LocalStorage + Supabase (Tables gis_ + Edge Functions)
   ============================================================================ */

(function () {
  "use strict";

  // --------------------------------------------------------------------------
  // 1. CONSTANTES OFFICIELLES & ETAT GLOBAL
  // --------------------------------------------------------------------------
  const STORAGE_KEYS = {
    SETTINGS: "gis_studio_settings_v2",
    STAFF: "gis_studio_staff_v2",
    DOCS: "gis_studio_docs_v2",
    INTERVENTIONS: "gis_studio_interventions_v2",
    ACTIVITY: "gis_studio_activity_v2",
  };

  const LEGAL = {
    NAME: "GENERAL INVESTMENT SERVICES",
    SHORT: "GIS",
    SLOGAN: "Cotoyez la qualite en faisant confiance a General Investment Services",
    RCCM: "CD/KIN/RCCM/14-A-05630",
    ID_NAT: "01-G4701-N54518E",
    NIF: "A0902274H",
  };

  const TAB_TITLES = {
    dashboard: "Tableau de Bord",
    badge: "Carte de Service PVC (CR80)",
    bcard: "Carte de Visite Corporate",
    cert3d: "Certificat Sanitaire 3D & Macaron",
    mission: "Ordre de Mission A4",
    intervention: "Fiche d'Intervention Terrain",
    kit: "Kit Digital & WhatsApp Business",
    staff: "Base Agents & Planche A4",
  };

  const SPLIT_TABS = new Set(["badge", "bcard", "cert3d", "mission"]);

  const DEFAULT_SETTINGS = {
    adresse_siege: "Kinshasa, Republique Democratique du Congo",
    telephones: "+243 991 599 600 / +243 830 240 073",
    email_officiel: "contact@gis-rdc.com",
    site_web: "www.gis-rdc.com",
    pin_direction: "2026",
    logoCustom: "",
    stampPng: "",
    signaturePng: "",
    sbUrl: "",
    sbKey: "",
  };

  const DEFAULT_STAFF = [
    {
      matricule: "GIS-2026-001",
      nom_complet: "KABONGO MUTOMBO Jean-Luc",
      poste: "Superviseur Technique 3D",
      departement: "Operations 3D",
      telephone: "+243 991 599 600",
      statut: "ACTIF",
      date_expiration: "2027-12-31",
      photo_url: "",
    },
    {
      matricule: "GIS-2026-002",
      nom_complet: "MBUYI KASONGO Sarah",
      poste: "Chef d'Equipe Nettoyage",
      departement: "Nettoyage Industriel",
      telephone: "+243 830 240 073",
      statut: "ACTIF",
      date_expiration: "2027-12-31",
      photo_url: "",
    },
    {
      matricule: "GIS-2026-003",
      nom_complet: "TSHIBANGU ILUNGA Patrick",
      poste: "Technicien Elagueur & Abattage",
      departement: "Abattage & Assainissement",
      telephone: "+243 991 599 600",
      statut: "ACTIF",
      date_expiration: "2027-06-30",
      photo_url: "",
    },
  ];

  const state = {
    activeTab: "dashboard",
    isDirectionMode: false,
    supabaseClient: null,
    settings: loadJSON(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS),
    staff: loadJSON(STORAGE_KEYS.STAFF, DEFAULT_STAFF),
    docs: loadJSON(STORAGE_KEYS.DOCS, []),
    interventions: loadJSON(STORAGE_KEYS.INTERVENTIONS, []),
    activity: loadJSON(STORAGE_KEYS.ACTIVITY, []),
    selectedBatch: new Set(),
    badgeFlipped: false,
    bcardFlipped: false,
    badgePhoto: {
      dataUrl: "",
      zoom: 100,
      x: 0,
      y: 0,
    },
    sigPads: {},
  };

  // --------------------------------------------------------------------------
  // 2. UTILITAIRES GENERAUX & RENDU LOGO / SCEAU
  // --------------------------------------------------------------------------
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return structuredClone(fallback);
      const parsed = JSON.parse(raw);
      return Array.isArray(fallback)
        ? (Array.isArray(parsed) ? parsed : structuredClone(fallback))
        : { ...fallback, ...parsed };
    } catch {
      return structuredClone(fallback);
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      showToast("Stockage local sature : reduisez la taille des images importees.", "error");
    }
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function todayISO(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function formatDateFR(iso) {
    if (!iso) return "--/--/----";
    const parts = String(iso).slice(0, 10).split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function getNextLocalRef(prefix) {
    const year = new Date().getFullYear();
    const list = prefix === "GIS-INT" ? state.interventions : state.docs;
    let maxNum = 0;
    const regex = new RegExp(`^${prefix}-${year}-(\\d+)$`);
    for (const item of list) {
      const m = String(item.reference || "").match(regex);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
    return `${prefix}-${year}-${String(maxNum + 1).padStart(3, "0")}`;
  }

  function pushActivity(title, meta) {
    state.activity.unshift({
      title,
      meta,
      at: new Date().toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
    });
    state.activity = state.activity.slice(0, 12);
    saveJSON(STORAGE_KEYS.ACTIVITY, state.activity);
    renderDashboard();
  }

  function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const colors = {
      success: "bg-emerald-700 text-white border-emerald-800",
      error: "bg-gisRed text-white border-gisRedDark",
      info: "bg-gisNavy text-white border-gisNavyDark",
    };
    const el = document.createElement("div");
    el.className = `toast-item px-4 py-2.5 rounded-lg border shadow-lg text-xs font-medium max-w-sm ${colors[type] || colors.info}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function getGisLogoHTML(inverse = false) {
    if (state.settings.logoCustom) {
      return `<img src="${state.settings.logoCustom}" alt="Logo GIS" class="w-full h-auto object-contain">`;
    }
    const navy = inverse ? "#FFFFFF" : "#123466";
    const red = inverse ? "#FF4D55" : "#DC141E";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 320" class="w-full h-auto block" role="img" aria-label="GIS">
      <text x="300" y="166" text-anchor="middle" font-family="Montserrat, Arial, sans-serif" font-weight="800" font-size="162" letter-spacing="6" fill="${red}">GIS</text>
      <path d="M 116 196 C 122 180, 132 170, 142 173 C 224 208, 376 208, 458 173 C 468 170, 478 180, 484 196 C 486 203, 478 209, 466 214 C 378 244, 222 244, 134 214 C 122 209, 114 203, 116 196 Z" fill="${navy}"/>
      <rect x="44" y="246" width="512" height="4.5" fill="${red}"/>
      <text x="300" y="294" text-anchor="middle" font-family="Montserrat, Arial, sans-serif" font-weight="700" font-size="31" letter-spacing="2" fill="${navy}">GENERAL INVESTMENT SERVICES</text>
    </svg>`;
  }

  function getOfficialStampHTML(size = 82) {
    if (state.settings.stampPng) {
      return `<img src="${state.settings.stampPng}" alt="Cachet GIS" style="width:${size}px;height:${size}px;object-fit:contain;" class="mx-auto">`;
    }
    return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" class="mx-auto opacity-90">
      <circle cx="60" cy="60" r="54" fill="none" stroke="#123466" stroke-width="2.5"/>
      <circle cx="60" cy="60" r="48" fill="none" stroke="#123466" stroke-width="1" stroke-dasharray="3 2"/>
      <circle cx="60" cy="60" r="30" fill="none" stroke="#DC141E" stroke-width="1.2"/>
      <text x="60" y="26" text-anchor="middle" font-family="Montserrat, Arial, sans-serif" font-size="7.5" font-weight="700" fill="#123466">GENERAL INVESTMENT</text>
      <text x="60" y="100" text-anchor="middle" font-family="Montserrat, Arial, sans-serif" font-size="7.5" font-weight="700" fill="#123466">SERVICES • KINSHASA</text>
      <text x="60" y="61" text-anchor="middle" font-family="Montserrat, Arial, sans-serif" font-size="18" font-weight="800" fill="#DC141E">GIS</text>
      <text x="60" y="74" text-anchor="middle" font-family="Montserrat, Arial, sans-serif" font-size="6.5" font-weight="700" fill="#123466">DIRECTION</text>
    </svg>`;
  }

  function getSignatureDGHTML() {
    if (state.settings.signaturePng) {
      return `<img src="${state.settings.signaturePng}" alt="Signature Direction" class="h-10 mx-auto object-contain">`;
    }
    return `<div class="h-8 border-b border-dashed border-slate-400 w-28 mx-auto"></div>`;
  }

  function refreshStaticLogos() {
    document.querySelectorAll("[data-gis-logo]").forEach((el) => {
      el.innerHTML = getGisLogoHTML(false);
    });
  }

  function getVerifyURL(matricule) {
    const clean = encodeURIComponent(String(matricule || "").trim().toUpperCase());
    const base = window.location.href.split("#")[0];
    return `${base}#verifier?matricule=${clean}`;
  }

  function renderQRInto(containerEl, text, size = 72) {
    if (!containerEl || typeof window.QRCode === "undefined") return;
    containerEl.innerHTML = "";
    try {
      new window.QRCode(containerEl, {
        text: text || "GENERAL INVESTMENT SERVICES",
        width: size,
        height: size,
        colorDark: "#123466",
        colorLight: "#FFFFFF",
        correctLevel: window.QRCode.CorrectLevel.M,
      });
    } catch {
      containerEl.innerHTML = `<div class="text-[9px] text-slate-400 p-2">QR</div>`;
    }
  }

  function getInitials(name) {
    return String(name || "GIS")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] || "")
      .join("")
      .toUpperCase();
  }

  // --------------------------------------------------------------------------
  // 3. CONNEXION SUPABASE & EDGE FUNCTIONS
  // --------------------------------------------------------------------------
  function initSupabaseClient() {
    const pill = document.getElementById("sb-status-pill");
    const url = (state.settings.sbUrl || "").trim();
    const key = (state.settings.sbKey || "").trim();

    if (url && key && window.supabase && typeof window.supabase.createClient === "function") {
      try {
        state.supabaseClient = window.supabase.createClient(url, key);
        if (pill) {
          pill.className = "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold";
          pill.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>Cloud`;
        }
        return true;
      } catch {
        state.supabaseClient = null;
      }
    }

    state.supabaseClient = null;
    if (pill) {
      pill.className = "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-medium";
      pill.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-slate-500"></span>Local`;
    }
    return false;
  }

  async function callEdgeFunction(fnName, payload, method = "POST") {
    const url = (state.settings.sbUrl || "").trim().replace(/\/+$/, "");
    const key = (state.settings.sbKey || "").trim();
    if (!url || !key) return null;

    const endpoint = method === "GET"
      ? `${url}/functions/v1/${fnName}${payload}`
      : `${url}/functions/v1/${fnName}`;

    const headers = {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    };

    if (state.isDirectionMode || state.settings.pin_direction) {
      headers["x-gis-pin"] = state.settings.pin_direction || "2026";
    }

    const res = await fetch(endpoint, {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(payload) : undefined,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Erreur Edge Function (${res.status})`);
    }
    return data;
  }

  window.syncWithSupabase = async function () {
    if (!state.supabaseClient) {
      showToast("Mode local actif. Renseignez vos cles dans Parametres pour activer Supabase.", "info");
      return;
    }
    try {
      const { data: staffRows, error: staffErr } = await state.supabaseClient
        .from("gis_staff")
        .select("*")
        .order("created_at", { ascending: false });

      if (!staffErr && Array.isArray(staffRows) && staffRows.length > 0) {
        state.staff = staffRows;
        saveJSON(STORAGE_KEYS.STAFF, state.staff);
      }

      const { data: docRows } = await state.supabaseClient
        .from("gis_documents")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (Array.isArray(docRows)) {
        state.docs = docRows;
        saveJSON(STORAGE_KEYS.DOCS, state.docs);
      }

      renderDashboard();
      renderStaffTable();
      renderMissionStaffPicker();
      showToast("Synchronisation Supabase effectuee avec succes.", "success");
    } catch (err) {
      showToast("Echec de synchronisation : " + err.message, "error");
    }
  };

  // --------------------------------------------------------------------------
  // 4. NAVIGATION, SIDEBAR, MOBILE SWITCH & ROLE PIN
  // --------------------------------------------------------------------------
  window.switchTab = function (tabId) {
    state.activeTab = tabId;
    document.querySelectorAll(".tab-section").forEach((sec) => {
      sec.classList.toggle("hidden", sec.id !== `tab-${tabId}`);
    });
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabId);
    });
    const titleEl = document.getElementById("topbar-title");
    if (titleEl) titleEl.textContent = TAB_TITLES[tabId] || "GIS Studio";

    const switcher = document.getElementById("mobile-view-switcher");
    if (switcher) {
      switcher.classList.toggle("hidden", !SPLIT_TABS.has(tabId));
    }

    if (tabId === "dashboard") renderDashboard();
    if (tabId === "badge") renderBadge();
    if (tabId === "bcard") renderBusinessCard();
    if (tabId === "cert3d") renderCert3D();
    if (tabId === "mission") {
      renderMissionStaffPicker();
      renderMissionPreview();
    }
    if (tabId === "kit") {
      renderEmailSignature();
      renderWhatsAppPoster();
    }
    if (tabId === "staff") renderStaffTable();

    toggleSidebar(false);
  };

  window.toggleSidebar = function (open) {
    const sb = document.getElementById("sidebar");
    const bd = document.getElementById("sidebar-backdrop");
    if (!sb || !bd) return;
    if (open) {
      sb.classList.remove("-translate-x-full");
      bd.classList.remove("hidden");
    } else {
      sb.classList.add("-translate-x-full");
      bd.classList.add("hidden");
    }
  };

  window.setMobileView = function (mode) {
    const sec = document.getElementById(`tab-${state.activeTab}`);
    if (sec && sec.classList.contains("mobile-split")) {
      sec.setAttribute("data-mobile-view", mode);
    }
    const fBtn = document.getElementById("mv-form-btn");
    const pBtn = document.getElementById("mv-preview-btn");
    if (fBtn && pBtn) {
      if (mode === "form") {
        fBtn.className = "px-2.5 py-1 rounded-md bg-white shadow-sm font-semibold text-gisNavy";
        pBtn.className = "px-2.5 py-1 rounded-md text-slate-600 font-medium";
      } else {
        pBtn.className = "px-2.5 py-1 rounded-md bg-white shadow-sm font-semibold text-gisNavy";
        fBtn.className = "px-2.5 py-1 rounded-md text-slate-600 font-medium";
      }
    }
  };

  window.openPinModal = function () {
    document.getElementById("pin-input").value = "";
    document.getElementById("pin-lock-btn").classList.toggle("hidden", !state.isDirectionMode);
    document.getElementById("pin-modal").classList.remove("hidden");
    setTimeout(() => document.getElementById("pin-input").focus(), 60);
  };

  window.closePinModal = function () {
    document.getElementById("pin-modal").classList.add("hidden");
  };

  window.verifyDirectionPin = function () {
    const val = document.getElementById("pin-input").value.trim();
    const expected = (state.settings.pin_direction || "2026").trim();
    if (val === expected) {
      state.isDirectionMode = true;
      updateRoleBadge();
      closePinModal();
      showToast("Session Direction Generale deverrouillee.", "success");
    } else {
      showToast("Code PIN incorrect.", "error");
    }
  };

  window.lockDirectionMode = function () {
    state.isDirectionMode = false;
    updateRoleBadge();
    closePinModal();
    showToast("Retour au mode Administration.", "info");
  };

  function updateRoleBadge() {
    const lbl = document.getElementById("role-label");
    if (lbl) {
      lbl.textContent = state.isDirectionMode ? "Direction Generale" : "Mode Administration";
    }
    renderStaffTable();
  }

  // --------------------------------------------------------------------------
  // 5. PARAMETRES GLOBAUX
  // --------------------------------------------------------------------------
  window.openSettingsModal = function () {
    document.getElementById("set-address").value = state.settings.adresse_siege || "";
    document.getElementById("set-phones").value = state.settings.telephones || "";
    document.getElementById("set-email").value = state.settings.email_officiel || "";
    document.getElementById("set-web").value = state.settings.site_web || "";
    document.getElementById("set-pin").value = state.settings.pin_direction || "2026";
    document.getElementById("set-sb-url").value = state.settings.sbUrl || "";
    document.getElementById("set-sb-key").value = state.settings.sbKey || "";
    document.getElementById("settings-modal").classList.remove("hidden");
  };

  window.closeSettingsModal = function () {
    document.getElementById("settings-modal").classList.add("hidden");
  };

  window.clearAsset = function (key) {
    state.settings[key] = "";
    saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
    refreshAllViews();
    showToast("Element reinitialise par defaut.", "info");
  };

  window.saveGlobalSettings = function () {
    state.settings.adresse_siege = document.getElementById("set-address").value.trim() || DEFAULT_SETTINGS.adresse_siege;
    state.settings.telephones = document.getElementById("set-phones").value.trim() || DEFAULT_SETTINGS.telephones;
    state.settings.email_officiel = document.getElementById("set-email").value.trim() || DEFAULT_SETTINGS.email_officiel;
    state.settings.site_web = document.getElementById("set-web").value.trim() || DEFAULT_SETTINGS.site_web;
    const pin = document.getElementById("set-pin").value.trim();
    if (pin) state.settings.pin_direction = pin;
    state.settings.sbUrl = document.getElementById("set-sb-url").value.trim();
    state.settings.sbKey = document.getElementById("set-sb-key").value.trim();

    saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
    initSupabaseClient();
    refreshAllViews();
    closeSettingsModal();
    showToast("Parametres globaux GIS enregistres.", "success");
  };

  function bindFileToSetting(inputId, settingKey) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    inp.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.settings[settingKey] = reader.result;
        saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
        refreshAllViews();
        showToast("Visuel importe avec succes.", "success");
      };
      reader.readAsDataURL(file);
    });
  }

  function refreshAllViews() {
    refreshStaticLogos();
    renderDashboard();
    renderBadge();
    renderBusinessCard();
    renderCert3D();
    renderMissionPreview();
    renderEmailSignature();
    renderWhatsAppPoster();
  }

  // --------------------------------------------------------------------------
  // 6. MODULE 1 : TABLEAU DE BORD
  // --------------------------------------------------------------------------
  function renderDashboard() {
    const activeCount = state.staff.filter((s) => s.statut === "ACTIF").length;
    const certsCount = state.docs.filter((d) => d.type_doc === "CERTIFICAT_3D" || d.type_doc === "MACARON").length;
    const missionsCount = state.docs.filter((d) => d.type_doc === "ORDRE_MISSION").length;

    const setTxt = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    };

    setTxt("kpi-staff-active", activeCount);
    setTxt("kpi-certs", certsCount);
    setTxt("kpi-missions", missionsCount);
    setTxt("kpi-interventions", state.interventions.length);
    setTxt("dash-phones", state.settings.telephones);
    setTxt("dash-address", state.settings.adresse_siege);

    const listEl = document.getElementById("dashboard-activity");
    if (!listEl) return;
    if (state.activity.length === 0) {
      listEl.innerHTML = `<div class="py-6 text-center text-xs text-slate-400">Aucune emission enregistree pour cette session. Creez un badge, un certificat 3D ou un ordre de mission.</div>`;
      return;
    }
    listEl.innerHTML = state.activity
      .map(
        (item) => `
      <div class="py-2.5 flex items-center justify-between gap-3">
        <div>
          <div class="text-xs font-semibold text-slate-800">${esc(item.title)}</div>
          <div class="text-[11px] text-slate-500">${esc(item.meta)}</div>
        </div>
        <span class="text-[10px] font-mono text-slate-400 shrink-0">${esc(item.at)}</span>
      </div>`,
      )
      .join("");
  }

  // --------------------------------------------------------------------------
  // 7. MODULE 2 : CARTE DE SERVICE PVC (CR80)
  // --------------------------------------------------------------------------
  function getBadgeFormData() {
    return {
      orientation: document.getElementById("badge-orientation")?.value || "vertical",
      theme: document.getElementById("badge-theme")?.value || "classic",
      matricule: (document.getElementById("badge-matricule")?.value || "GIS-2026-001").trim().toUpperCase(),
      statut: document.getElementById("badge-status")?.value || "ACTIF",
      nom_complet: document.getElementById("badge-name")?.value.trim() || "NOM AGENT",
      poste: document.getElementById("badge-role")?.value.trim() || "Technicien GIS",
      departement: document.getElementById("badge-dept")?.value || "Operations 3D",
      telephone: document.getElementById("badge-phone")?.value.trim() || "",
      date_expiration: document.getElementById("badge-expiry")?.value || "2027-12-31",
    };
  }

  function renderBadge() {
    const d = getBadgeFormData();
    const flipper = document.getElementById("badge-flipper");
    const front = document.getElementById("badge-front");
    const back = document.getElementById("badge-back");
    if (!flipper || !front || !back) return;

    const isVert = d.orientation === "vertical";
    flipper.classList.toggle("cr80-vertical", isVert);
    flipper.classList.toggle("cr80-horizontal", !isVert);

    const isNavy = d.theme === "navy";
    const isPrestige = d.theme === "prestige";

    const photoHTML = state.badgePhoto.dataUrl
      ? `<img id="badge-photo-img" src="${state.badgePhoto.dataUrl}" alt="Photo Agent" class="photo-draggable w-full h-full object-cover" style="transform: translate(${state.badgePhoto.x}px, ${state.badgePhoto.y}px) scale(${state.badgePhoto.zoom / 100});">`
      : `<div class="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-gisNavy">
           <span class="font-display font-extrabold text-xl tracking-wider">${esc(getInitials(d.nom_complet))}</span>
           <span class="text-[9px] text-slate-400 uppercase mt-0.5">Photo Agent</span>
         </div>`;

    const statusBadge =
      d.statut === "ACTIF"
        ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800">ACTIF</span>`
        : `<span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-red-100 text-red-700">${esc(d.statut)}</span>`;

    if (isVert) {
      const topBg = isNavy ? "bg-gisNavy" : isPrestige ? "bg-gradient-to-r from-gisNavy to-gisNavyDark" : "bg-white border-b border-slate-200";
      const bodyBg = isNavy ? "bg-gisNavyDark text-white" : "bg-white text-slate-900";
      front.innerHTML = `
        <div class="w-full h-full flex flex-col justify-between ${bodyBg} relative">
          <div class="${topBg} px-4 pt-3.5 pb-3 text-center relative">
            <div class="w-28 mx-auto">${getGisLogoHTML(isNavy || isPrestige)}</div>
            <div class="mt-2 h-1 w-full rounded-full bg-gisRed"></div>
            <div class="mt-1.5 text-[9px] font-bold uppercase tracking-[0.2em] ${isNavy || isPrestige ? "text-slate-200" : "text-gisNavy"}">Carte de Service Officielle</div>
          </div>

          <div class="flex-1 flex flex-col items-center justify-center px-5 py-3 text-center">
            <div id="badge-photo-frame" class="w-28 h-28 rounded-xl overflow-hidden border-[3px] border-gisNavy shadow-md bg-white relative">
              ${photoHTML}
            </div>
            <div class="mt-3 font-display font-extrabold text-[14px] leading-tight uppercase ${isNavy ? "text-white" : "text-gisNavy"}">${esc(d.nom_complet)}</div>
            <div class="mt-1 text-[11px] font-semibold text-gisRed">${esc(d.poste)}</div>
            <div class="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-semibold ${isNavy ? "bg-white/10 text-slate-200" : "bg-slate-100 text-slate-700"}">
              ${esc(d.departement)}
            </div>
          </div>

          <div class="px-4 py-2.5 ${isNavy ? "bg-black/25 border-t border-white/10" : "bg-gisNavy text-white"} flex items-center justify-between text-[10px]">
            <div>
              <div class="text-[8px] uppercase tracking-wider text-slate-300">Matricule</div>
              <div class="font-mono font-bold tracking-wider">${esc(d.matricule)}</div>
            </div>
            <div class="text-right">
              <div class="text-[8px] uppercase tracking-wider text-slate-300">Validite</div>
              <div class="font-semibold">${formatDateFR(d.date_expiration)}</div>
            </div>
          </div>
        </div>`;
    } else {
      const leftPanel = isNavy || isPrestige ? "bg-gisNavy text-white" : "bg-slate-50 border-r border-slate-200 text-gisNavy";
      front.innerHTML = `
        <div class="w-full h-full flex bg-white relative">
          <div class="w-[38%] ${leftPanel} p-4 flex flex-col items-center justify-between text-center">
            <div class="w-24">${getGisLogoHTML(isNavy || isPrestige)}</div>
            <div id="badge-photo-frame" class="w-24 h-28 rounded-lg overflow-hidden border-2 ${isNavy || isPrestige ? "border-white" : "border-gisNavy"} shadow bg-white relative">
              ${photoHTML}
            </div>
            <div class="font-mono text-[10px] font-bold tracking-wider px-2 py-0.5 rounded ${isNavy || isPrestige ? "bg-gisRed text-white" : "bg-gisNavy text-white"}">${esc(d.matricule)}</div>
          </div>

          <div class="flex-1 p-5 flex flex-col justify-between">
            <div class="flex items-start justify-between border-b border-slate-200 pb-2">
              <div>
                <div class="text-[9px] font-bold uppercase tracking-widest text-gisRed">Carte de Service</div>
                <div class="text-[10px] font-semibold text-slate-500">General Investment Services</div>
              </div>
              ${statusBadge}
            </div>

            <div class="space-y-1">
              <div class="font-display font-extrabold text-base leading-tight text-gisNavy uppercase">${esc(d.nom_complet)}</div>
              <div class="text-xs font-bold text-gisRed">${esc(d.poste)}</div>
              <div class="text-[11px] font-medium text-slate-600">Dept : ${esc(d.departement)}</div>
            </div>

            <div class="flex items-end justify-between border-t border-slate-100 pt-2 text-[10px] text-slate-600">
              <div>
                <div>Tel : <strong class="text-slate-800">${esc(d.telephone || state.settings.telephones.split("/")[0])}</strong></div>
                <div>Valide jusqu'au : <strong class="text-slate-800">${formatDateFR(d.date_expiration)}</strong></div>
              </div>
              <div id="badge-front-mini-qr" class="p-1 bg-white border border-slate-200 rounded"></div>
            </div>
          </div>
        </div>`;
      setTimeout(() => renderQRInto(document.getElementById("badge-front-mini-qr"), getVerifyURL(d.matricule), 44), 10);
    }

    // VERSO DU BADGE (Commun Vertical & Horizontal)
    back.innerHTML = `
      <div class="w-full h-full bg-white flex flex-col justify-between p-4 text-slate-800 relative">
        <div class="h-1.5 w-full bg-gradient-to-r from-gisNavy via-gisNavy to-gisRed rounded-full"></div>

        <div class="flex ${isVert ? "flex-col items-center text-center gap-2.5" : "items-center justify-between gap-4"} my-auto">
          <div class="p-2 bg-white border border-slate-200 rounded-lg shadow-xs shrink-0">
            <div id="badge-back-qr"></div>
            <div class="text-[8px] font-bold uppercase tracking-wider text-gisNavy text-center mt-1">Scanner pour verifier</div>
          </div>

          <div class="space-y-2 ${isVert ? "text-center" : "text-left flex-1"}">
            <p class="text-[9.5px] leading-relaxed text-slate-600">
              Cette carte est la propriete exclusive de <strong>General Investment Services (GIS)</strong>. Elle est strictement personnelle et doit etre restituee en fin de contrat ou en cas de perte.
            </p>
            <div class="text-[9px] text-gisNavy font-semibold">
              Direction &amp; Urgences : ${esc(state.settings.telephones)}<br>
              ${esc(state.settings.adresse_siege)}
            </div>
            <div class="flex items-center ${isVert ? "justify-center" : "justify-start"} gap-4 pt-1">
              <div class="text-center">
                ${getOfficialStampHTML(54)}
              </div>
              <div class="text-center">
                ${getSignatureDGHTML()}
                <div class="text-[8px] font-bold uppercase text-slate-500 mt-0.5">La Direction Generale</div>
              </div>
            </div>
          </div>
        </div>

        <div class="border-t border-slate-200 pt-1.5 text-center text-[8px] text-slate-500">
          RCCM ${LEGAL.RCCM} | ID. NAT. ${LEGAL.ID_NAT} | IMPOT ${LEGAL.NIF}
        </div>
      </div>`;

    setTimeout(() => {
      renderQRInto(document.getElementById("badge-back-qr"), getVerifyURL(d.matricule), isVert ? 88 : 96);
      attachPhotoDragHandlers();
    }, 10);
  }

  function attachPhotoDragHandlers() {
    const img = document.getElementById("badge-photo-img");
    if (!img) return;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;

    const onStart = (e) => {
      dragging = true;
      const pt = e.touches ? e.touches[0] : e;
      startX = pt.clientX;
      startY = pt.clientY;
      origX = state.badgePhoto.x;
      origY = state.badgePhoto.y;
      e.preventDefault();
    };

    const onMove = (e) => {
      if (!dragging) return;
      const pt = e.touches ? e.touches[0] : e;
      state.badgePhoto.x = Math.round(origX + (pt.clientX - startX));
      state.badgePhoto.y = Math.round(origY + (pt.clientY - startY));
      img.style.transform = `translate(${state.badgePhoto.x}px, ${state.badgePhoto.y}px) scale(${state.badgePhoto.zoom / 100})`;
    };

    const onEnd = () => {
      dragging = false;
    };

    img.addEventListener("mousedown", onStart);
    img.addEventListener("touchstart", onStart, { passive: false });
    window.addEventListener("mousemove", onMove);
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("mouseup", onEnd);
    window.addEventListener("touchend", onEnd);
  }

  window.resetBadgePhotoPos = function () {
    state.badgePhoto.x = 0;
    state.badgePhoto.y = 0;
    state.badgePhoto.zoom = 100;
    const zoomInput = document.getElementById("badge-photo-zoom");
    if (zoomInput) zoomInput.value = "100";
    renderBadge();
  };

  window.saveBadgeToStaff = async function () {
    const d = getBadgeFormData();
    if (!d.matricule || !d.nom_complet) {
      showToast("Matricule et nom complet sont obligatoires.", "error");
      return;
    }

    const record = {
      matricule: d.matricule,
      nom_complet: d.nom_complet,
      poste: d.poste,
      departement: d.departement,
      telephone: d.telephone,
      statut: d.statut,
      date_expiration: d.date_expiration,
      photo_url: state.badgePhoto.dataUrl || "",
    };

    const idx = state.staff.findIndex((s) => s.matricule === record.matricule);
    if (idx >= 0) state.staff[idx] = { ...state.staff[idx], ...record };
    else state.staff.unshift(record);

    saveJSON(STORAGE_KEYS.STAFF, state.staff);
    pushActivity(`Badge agent enregistre : ${record.matricule}`, `${record.nom_complet} — ${record.poste}`);
    renderStaffTable();
    renderMissionStaffPicker();

    if (state.settings.sbUrl && state.settings.sbKey) {
      try {
        await callEdgeFunction("issue-document", { action: "upsert_staff", ...record });
        showToast(`Agent ${record.matricule} synchronise sur Supabase.`, "success");
        return;
      } catch (err) {
        showToast(`Enregistre en local (Supabase : ${err.message})`, "info");
        return;
      }
    }

    showToast(`Agent ${record.matricule} enregistre dans la base GIS.`, "success");
  };

  // --------------------------------------------------------------------------
  // 8. MODULE 3 : CARTE DE VISITE CORPORATE (85 x 55 mm)
  // --------------------------------------------------------------------------
  function getBCardData() {
    return {
      theme: document.getElementById("bc-theme")?.value || "white",
      name: document.getElementById("bc-name")?.value.trim() || "Merveille K.",
      title: document.getElementById("bc-title")?.value.trim() || "Direction",
      phone: document.getElementById("bc-phone")?.value.trim() || "",
      phone2: document.getElementById("bc-phone2")?.value.trim() || "",
      email: document.getElementById("bc-email")?.value.trim() || "",
      web: document.getElementById("bc-web")?.value.trim() || "",
      address: document.getElementById("bc-address")?.value.trim() || "",
    };
  }

  function buildVCardString(d) {
    return [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `FN:${d.name}`,
      `ORG:General Investment Services (GIS)`,
      `TITLE:${d.title}`,
      d.phone ? `TEL;TYPE=CELL,VOICE:${d.phone}` : "",
      d.phone2 ? `TEL;TYPE=WORK,VOICE:${d.phone2}` : "",
      d.email ? `EMAIL;TYPE=WORK:${d.email}` : "",
      d.web ? `URL:https://${d.web.replace(/^https?:\/\//, "")}` : "",
      d.address ? `ADR;TYPE=WORK:;;${d.address};Kinshasa;;;RDC` : "",
      "END:VCARD",
    ]
      .filter(Boolean)
      .join("\n");
  }

  function renderBusinessCard() {
    const d = getBCardData();
    const front = document.getElementById("bcard-front");
    const back = document.getElementById("bcard-back");
    if (!front || !back) return;

    const isNavy = d.theme === "navy";
    const isSplit = d.theme === "split";

    if (isSplit) {
      front.innerHTML = `
        <div class="w-full h-full flex bg-white">
          <div class="w-[38%] bg-gisNavy p-5 flex flex-col items-center justify-between text-white">
            <div class="w-32 mt-2">${getGisLogoHTML(true)}</div>
            <div class="w-full space-y-2 text-center">
              <div class="h-0.5 bg-gisRed w-10 mx-auto"></div>
              <div class="text-[8.5px] text-slate-300 leading-snug">${LEGAL.SLOGAN}</div>
            </div>
          </div>
          <div class="flex-1 p-6 flex flex-col justify-between">
            <div>
              <div class="font-display font-extrabold text-lg text-gisNavy leading-tight">${esc(d.name)}</div>
              <div class="text-xs font-bold text-gisRed mt-0.5">${esc(d.title)}</div>
            </div>
            <div class="space-y-1.5 text-[10.5px] text-slate-700">
              ${d.phone ? `<div><strong class="text-gisNavy">T :</strong> ${esc(d.phone)}${d.phone2 ? " / " + esc(d.phone2) : ""}</div>` : ""}
              ${d.email ? `<div><strong class="text-gisNavy">E :</strong> ${esc(d.email)}</div>` : ""}
              ${d.web ? `<div><strong class="text-gisNavy">W :</strong> ${esc(d.web)}</div>` : ""}
              ${d.address ? `<div><strong class="text-gisNavy">A :</strong> ${esc(d.address)}</div>` : ""}
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-slate-100">
              <span class="text-[8px] text-slate-400">RCCM ${LEGAL.RCCM}</span>
              <div id="bcard-front-qr" class="p-1 bg-white border border-slate-200 rounded"></div>
            </div>
          </div>
        </div>`;
    } else {
      front.innerHTML = `
        <div class="w-full h-full p-6 flex flex-col justify-between relative ${isNavy ? "bg-gisNavy text-white" : "bg-white text-slate-900"}">
          <div class="absolute top-0 left-0 right-0 h-1.5 bg-gisRed"></div>
          <div class="flex items-start justify-between">
            <div class="w-36">${getGisLogoHTML(isNavy)}</div>
            <div id="bcard-front-qr" class="p-1.5 bg-white rounded-lg shadow-xs border border-slate-200"></div>
          </div>
          <div>
            <div class="font-display font-extrabold text-xl ${isNavy ? "text-white" : "text-gisNavy"}">${esc(d.name)}</div>
            <div class="text-xs font-bold ${isNavy ? "text-red-300" : "text-gisRed"} uppercase tracking-wider mt-0.5">${esc(d.title)}</div>
          </div>
          <div class="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] ${isNavy ? "text-slate-200 border-t border-white/15" : "text-slate-600 border-t border-slate-200"} pt-2.5">
            <div>${esc(d.phone)}</div>
            <div class="text-right">${esc(d.email)}</div>
            <div>${esc(d.phone2 || d.web)}</div>
            <div class="text-right truncate">${esc(d.address)}</div>
          </div>
        </div>`;
    }

    back.innerHTML = `
      <div class="w-full h-full bg-gisNavy text-white p-6 flex flex-col justify-between relative overflow-hidden">
        <div class="absolute bottom-0 left-0 right-0 h-2 bg-gisRed"></div>
        <div class="flex items-center justify-between">
          <div class="w-36">${getGisLogoHTML(true)}</div>
          <span class="text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded bg-white/10 text-slate-200">Kinshasa — RDC</span>
        </div>

        <div class="space-y-2">
          <div class="text-[10px] font-bold uppercase tracking-[0.18em] text-red-300">Nos Poles d'Expertise</div>
          <div class="grid grid-cols-2 gap-2 text-[11px] font-medium text-white">
            <div class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-gisRed"></span>Nettoyage Professionnel</div>
            <div class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-gisRed"></span>Desinfection Sanitaire</div>
            <div class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-gisRed"></span>Desinsectisation</div>
            <div class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-gisRed"></span>Deratisation</div>
            <div class="col-span-2 flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-gisRed"></span>Abattage d'Arbres &amp; Assainissement</div>
          </div>
        </div>

        <div class="flex items-center justify-between text-[8.5px] text-slate-300 border-t border-white/15 pt-2">
          <span class="italic">${LEGAL.SLOGAN}</span>
          <span class="font-mono">${LEGAL.NIF}</span>
        </div>
      </div>`;

    setTimeout(() => {
      renderQRInto(document.getElementById("bcard-front-qr"), buildVCardString(d), isSplit ? 54 : 62);
    }, 10);
  }

  // Retournement 3D & Calques imprimerie
  window.flipCard = function (type) {
    if (type === "badge") {
      state.badgeFlipped = !state.badgeFlipped;
      document.getElementById("badge-flipper")?.classList.toggle("is-flipped", state.badgeFlipped);
      document.getElementById("badge-side-indicator").textContent = state.badgeFlipped ? "Face : Verso" : "Face : Recto";
    } else {
      state.bcardFlipped = !state.bcardFlipped;
      document.getElementById("bcard-flipper")?.classList.toggle("is-flipped", state.bcardFlipped);
      document.getElementById("bcard-side-indicator").textContent = state.bcardFlipped ? "Face : Verso" : "Face : Recto";
    }
  };

  window.toggleGuides = function (stageId, checked) {
    document.getElementById(stageId)?.classList.toggle("show-print-guides", checked);
  };

  // --------------------------------------------------------------------------
  // 9. EXPORT PNG 300 DPI & PDF CALIBRE EN MILLIMETRES (jsPDF)
  // --------------------------------------------------------------------------
  async function captureFaceClean(faceId) {
    const face = document.getElementById(faceId);
    if (!face || typeof window.html2canvas === "undefined") {
      throw new Error("Module html2canvas indisponible.");
    }
    const clone = face.cloneNode(true);
    clone.style.position = "fixed";
    clone.style.left = "-9999px";
    clone.style.top = "0";
    clone.style.transform = "none";
    clone.style.backfaceVisibility = "visible";
    clone.style.width = `${face.offsetWidth}px`;
    clone.style.height = `${face.offsetHeight}px`;
    clone.classList.remove("card-face-back");
    document.body.appendChild(clone);

    try {
      const canvas = await window.html2canvas(clone, {
        scale: 4,
        useCORS: true,
        backgroundColor: "#FFFFFF",
      });
      return canvas;
    } finally {
      clone.remove();
    }
  }

  window.exportCardPNG = async function (type) {
    try {
      const isBack = type === "badge" ? state.badgeFlipped : state.bcardFlipped;
      const faceId = `${type}-${isBack ? "back" : "front"}`;
      const canvas = await captureFaceClean(faceId);
      const link = document.createElement("a");
      link.download = `GIS-${type}-${isBack ? "verso" : "recto"}-300dpi.png`;
      link.href = canvas.toDataURL("image/png", 1.0);
      link.click();
      showToast("Export PNG haute definition (300 DPI) termine.", "success");
    } catch (e) {
      showToast("Erreur export PNG : " + e.message, "error");
    }
  };

  window.exportCardPDF = async function (type) {
    try {
      const { jsPDF } = window.jspdf;
      const frontCanvas = await captureFaceClean(`${type}-front`);
      const backCanvas = await captureFaceClean(`${type}-back`);

      let wMm = 85;
      let hMm = 55;
      let orient = "landscape";
      if (type === "badge") {
        const isVert = document.getElementById("badge-orientation")?.value === "vertical";
        wMm = isVert ? 54 : 85.6;
        hMm = isVert ? 85.6 : 54;
        orient = isVert ? "portrait" : "landscape";
      }

      const pdf = new jsPDF({ orientation: orient, unit: "mm", format: [wMm, hMm] });
      pdf.addImage(frontCanvas.toDataURL("image/png", 1.0), "PNG", 0, 0, wMm, hMm);
      pdf.addPage([wMm, hMm], orient);
      pdf.addImage(backCanvas.toDataURL("image/png", 1.0), "PNG", 0, 0, wMm, hMm);
      pdf.save(`GIS-${type}-Recto-Verso.pdf`);
      showToast(`PDF imprimeur calibre (${wMm} x ${hMm} mm) telecharge.`, "success");
    } catch (e) {
      showToast("Erreur export PDF : " + e.message, "error");
    }
  };

  window.exportElementPNG = async function (elId, filename) {
    try {
      const el = document.getElementById(elId);
      const canvas = await window.html2canvas(el, { scale: 3, useCORS: true, backgroundColor: "#FFFFFF" });
      const link = document.createElement("a");
      link.download = `${filename}.png`;
      link.href = canvas.toDataURL("image/png", 1.0);
      link.click();
      showToast("Image PNG HD telechargee.", "success");
    } catch (e) {
      showToast("Erreur export PNG : " + e.message, "error");
    }
  };

  window.exportElementPDF = async function (elId, filename, orientation = "portrait") {
    try {
      const { jsPDF } = window.jspdf;
      const el = document.getElementById(elId);
      const canvas = await window.html2canvas(el, { scale: 3, useCORS: true, backgroundColor: "#FFFFFF" });
      const pdf = new jsPDF({ orientation, unit: "mm", format: "a4" });
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const ratio = Math.min(pw / canvas.width, ph / canvas.height);
      const rw = canvas.width * ratio;
      const rh = canvas.height * ratio;
      const x = (pw - rw) / 2;
      const y = (ph - rh) / 2;
      pdf.addImage(canvas.toDataURL("image/png", 1.0), "PNG", x, y, rw, rh);
      pdf.save(`${filename}.pdf`);
      showToast("Document PDF A4 telecharge.", "success");
    } catch (e) {
      showToast("Erreur export PDF : " + e.message, "error");
    }
  };

  // --------------------------------------------------------------------------
  // 10. MODULE 4 : CERTIFICAT SANITAIRE 3D & MACARON VITRINE
  // --------------------------------------------------------------------------
  function renderCert3D() {
    const box = document.getElementById("cert-preview-box");
    if (!box) return;
    const format = document.getElementById("cert-format")?.value || "certificat";
    const ref = document.getElementById("cert-ref")?.value.trim() || getNextLocalRef("GIS-3D");
    const client = document.getElementById("cert-client")?.value.trim() || "Client GIS";
    const site = document.getElementById("cert-site")?.value.trim() || "Kinshasa, RDC";
    const dateInt = document.getElementById("cert-date")?.value || todayISO(0);
    const dateNext = document.getElementById("cert-next")?.value || todayISO(90);
    const supervisor = document.getElementById("cert-supervisor")?.value.trim() || "Direction Technique";
    const services = Array.from(document.querySelectorAll(".cert-svc:checked")).map((c) => c.value);

    if (format === "macaron") {
      box.innerHTML = `
        <div class="sheet-macaron rounded-2xl border-[6px] border-gisNavy p-6 flex flex-col justify-between text-center relative overflow-hidden">
          <div class="absolute top-0 left-0 right-0 h-2 bg-gisRed"></div>
          <div class="w-40 mx-auto pt-1">${getGisLogoHTML(false)}</div>

          <div class="space-y-1.5">
            <div class="inline-block px-3 py-1 rounded-full bg-gisNavy text-white text-[10px] font-bold uppercase tracking-widest">Site Protege &amp; Traite 3D</div>
            <div class="font-display font-extrabold text-base text-gisNavy leading-tight">${esc(client)}</div>
            <div class="text-[11px] font-semibold text-gisRed">${esc(services.join(" • ") || "Traitement Sanitaire 3D")}</div>
          </div>

          <div class="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
            <div>
              <div class="text-[9px] uppercase text-slate-500 font-semibold">Dernier Passage</div>
              <div class="font-bold text-gisNavy">${formatDateFR(dateInt)}</div>
            </div>
            <div>
              <div class="text-[9px] uppercase text-slate-500 font-semibold">Prochain Controle</div>
              <div class="font-bold text-gisRed">${formatDateFR(dateNext)}</div>
            </div>
          </div>

          <div class="flex items-center justify-between text-left border-t border-slate-200 pt-2">
            <div class="text-[9px] text-slate-500">
              <div class="font-mono font-bold text-gisNavy">${esc(ref)}</div>
              <div>Tel : ${esc(state.settings.telephones.split("/")[0])}</div>
            </div>
            <div id="cert-qr-box" class="p-1 bg-white border border-slate-200 rounded"></div>
          </div>
        </div>`;
    } else {
      box.innerHTML = `
        <div class="sheet-cert p-8 border-[8px] border-double border-gisNavy flex flex-col justify-between relative overflow-hidden">
          <div class="gis-watermark"><div class="w-80">${getGisLogoHTML(false)}</div></div>

          <div class="relative z-10 flex items-start justify-between border-b-2 border-gisRed pb-4">
            <div class="w-44">${getGisLogoHTML(false)}</div>
            <div class="text-right">
              <div class="font-display font-extrabold text-lg text-gisNavy tracking-wide uppercase">Certificat Sanitaire 3D</div>
              <div class="text-xs font-mono font-bold text-gisRed mt-0.5">Ref : ${esc(ref)}</div>
              <div class="text-[10px] text-slate-500 mt-1">Kinshasa, le ${formatDateFR(dateInt)}</div>
            </div>
          </div>

          <div class="relative z-10 py-5 space-y-4">
            <p class="text-xs text-slate-600 leading-relaxed">
              Nous soussignes, <strong>General Investment Services (GIS)</strong>, certifions avoir realise conformement aux normes d'hygiene et de salubrite publique les operations sanitaires ci-dessous au profit de :
            </p>
            <div class="bg-slate-50 border-l-4 border-gisNavy px-4 py-3 rounded-r-lg">
              <div class="font-display font-extrabold text-base text-gisNavy">${esc(client)}</div>
              <div class="text-xs text-slate-600 mt-0.5">Site : ${esc(site)}</div>
            </div>

            <div class="flex flex-wrap gap-2">
              ${(services.length ? services : ["Traitement Sanitaire"]).map((s) => `<span class="px-3 py-1 rounded-md bg-gisNavy/10 text-gisNavy text-xs font-bold">${esc(s)}</span>`).join("")}
            </div>

            <div class="grid grid-cols-3 gap-4 pt-2 text-xs">
              <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
                <div class="text-[10px] text-slate-500 uppercase">Date d'intervention</div>
                <div class="font-bold text-gisNavy mt-0.5">${formatDateFR(dateInt)}</div>
              </div>
              <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
                <div class="text-[10px] text-slate-500 uppercase">Prochain controle</div>
                <div class="font-bold text-gisRed mt-0.5">${formatDateFR(dateNext)}</div>
              </div>
              <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
                <div class="text-[10px] text-slate-500 uppercase">Superviseur</div>
                <div class="font-bold text-slate-800 mt-0.5 truncate">${esc(supervisor)}</div>
              </div>
            </div>
          </div>

          <div class="relative z-10 flex items-end justify-between border-t border-slate-200 pt-3">
            <div class="flex items-center gap-3">
              <div id="cert-qr-box" class="p-1 bg-white border border-slate-200 rounded"></div>
              <div class="text-[9px] text-slate-500 leading-snug">
                <div class="font-bold text-gisNavy">${LEGAL.NAME}</div>
                <div>RCCM ${LEGAL.RCCM} | ID. NAT. ${LEGAL.ID_NAT} | IMPOT ${LEGAL.NIF}</div>
                <div>${esc(state.settings.telephones)} — ${esc(state.settings.adresse_siege)}</div>
              </div>
            </div>
            <div class="flex items-center gap-3">
              ${getOfficialStampHTML(66)}
              <div class="text-center">
                ${getSignatureDGHTML()}
                <div class="text-[9px] font-bold uppercase text-gisNavy mt-1">Direction Generale</div>
              </div>
            </div>
          </div>
        </div>`;
    }

    setTimeout(() => {
      renderQRInto(document.getElementById("cert-qr-box"), `GIS-CERT|${ref}|${client}|${dateInt}`, 54);
    }, 10);
  }

  window.saveCert3D = async function () {
    const client = document.getElementById("cert-client")?.value.trim();
    if (!client) {
      showToast("Veuillez saisir le nom du client.", "error");
      return;
    }
    const format = document.getElementById("cert-format")?.value;
    const type_doc = format === "macaron" ? "MACARON" : "CERTIFICAT_3D";
    const services = Array.from(document.querySelectorAll(".cert-svc:checked")).map((c) => c.value).join(", ");
    let ref = document.getElementById("cert-ref")?.value.trim() || getNextLocalRef("GIS-3D");

    const payload = {
      reference: ref,
      type_doc,
      client_nom: client,
      site_adresse: document.getElementById("cert-site")?.value.trim(),
      service_concerne: services,
      date_intervention: document.getElementById("cert-date")?.value || todayISO(0),
      prochain_controle: document.getElementById("cert-next")?.value || todayISO(90),
    };

    if (state.settings.sbUrl && state.settings.sbKey) {
      try {
        const res = await callEdgeFunction("issue-document", { action: "issue_document", ...payload });
        if (res?.document?.reference) {
          payload.reference = res.document.reference;
          document.getElementById("cert-ref").value = payload.reference;
          renderCert3D();
        }
      } catch (err) {
        showToast("Archive en local (Edge Function : " + err.message + ")", "info");
      }
    }

    state.docs.unshift(payload);
    saveJSON(STORAGE_KEYS.DOCS, state.docs);
    pushActivity(`Certificat 3D emis : ${payload.reference}`, `${client} (${services || "3D"})`);
    document.getElementById("cert-ref").value = getNextLocalRef("GIS-3D");
    showToast(`Document ${payload.reference} archive avec succes.`, "success");
  };

  // --------------------------------------------------------------------------
  // 11. MODULE 5 : ORDRE DE MISSION A4
  // --------------------------------------------------------------------------
  function renderMissionStaffPicker() {
    const picker = document.getElementById("om-staff-picker");
    if (!picker) return;
    const activeStaff = state.staff.filter((s) => s.statut === "ACTIF");
    if (activeStaff.length === 0) {
      picker.innerHTML = `<div class="text-slate-400 italic p-1">Aucun agent actif enregistre.</div>`;
      return;
    }
    picker.innerHTML = activeStaff
      .map(
        (s, idx) => `
      <label class="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-white border border-slate-200 cursor-pointer hover:bg-slate-50">
        <span class="flex items-center gap-2">
          <input type="checkbox" class="om-agent-chk accent-gisNavy" value="${esc(s.matricule)}" ${idx < 2 ? "checked" : ""}>
          <span class="font-semibold text-slate-800">${esc(s.nom_complet)}</span>
        </span>
        <span class="font-mono text-[10px] text-gisNavy">${esc(s.matricule)}</span>
      </label>`,
      )
      .join("");

    picker.querySelectorAll(".om-agent-chk").forEach((c) => c.addEventListener("change", renderMissionPreview));
  }

  function renderMissionPreview() {
    const sheet = document.getElementById("om-preview-sheet");
    if (!sheet) return;
    const ref = document.getElementById("om-ref")?.value.trim() || getNextLocalRef("GIS-OM");
    const client = document.getElementById("om-client")?.value.trim() || "Client GIS";
    const objet = document.getElementById("om-objet")?.value.trim() || "Intervention technique";
    const start = document.getElementById("om-date-start")?.value || todayISO(0);
    const end = document.getElementById("om-date-end")?.value || todayISO(0);
    const materiel = document.getElementById("om-materiel")?.value.trim() || "";

    const selectedMats = Array.from(document.querySelectorAll(".om-agent-chk:checked")).map((c) => c.value);
    const agents = state.staff.filter((s) => selectedMats.includes(s.matricule));

    sheet.innerHTML = `
      <div class="gis-watermark"><div class="w-96">${getGisLogoHTML(false)}</div></div>

      <div class="relative z-10 space-y-6">
        <div class="flex items-start justify-between border-b-2 border-gisNavy pb-5">
          <div class="w-48">${getGisLogoHTML(false)}</div>
          <div class="text-right text-xs space-y-0.5 text-slate-600">
            <div class="font-display font-extrabold text-sm text-gisNavy">${LEGAL.NAME}</div>
            <div>${esc(state.settings.adresse_siege)}</div>
            <div>Tel : ${esc(state.settings.telephones)}</div>
            <div>Email : ${esc(state.settings.email_officiel)}</div>
          </div>
        </div>

        <div class="text-center py-2">
          <div class="inline-block px-6 py-2 bg-gisNavy text-white font-display font-extrabold text-base tracking-widest uppercase rounded">
            Ordre de Mission Officiel
          </div>
          <div class="mt-2 text-xs font-mono font-bold text-gisRed">N° ${esc(ref)} — Kinshasa, le ${formatDateFR(todayISO(0))}</div>
        </div>

        <div class="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs">
          <div>
            <div class="text-[10px] font-bold uppercase text-slate-500">Client / Site d'Intervention</div>
            <div class="font-bold text-gisNavy text-sm mt-0.5">${esc(client)}</div>
          </div>
          <div>
            <div class="text-[10px] font-bold uppercase text-slate-500">Periode Autorisee</div>
            <div class="font-bold text-slate-800 text-sm mt-0.5">Du ${formatDateFR(start)} au ${formatDateFR(end)}</div>
          </div>
          <div class="col-span-2 pt-2 border-t border-slate-200">
            <div class="text-[10px] font-bold uppercase text-slate-500">Objet de la Mission</div>
            <div class="font-semibold text-slate-800 mt-0.5">${esc(objet)}</div>
          </div>
        </div>

        <div>
          <div class="text-xs font-bold uppercase tracking-wider text-gisNavy mb-2">Equipe Accreditee &amp; Identifiee</div>
          <table class="w-full text-xs border border-slate-200 border-collapse">
            <thead>
              <tr class="bg-gisNavy text-white">
                <th class="py-2 px-3 text-left">Matricule</th>
                <th class="py-2 px-3 text-left">Nom &amp; Post-nom</th>
                <th class="py-2 px-3 text-left">Fonction</th>
                <th class="py-2 px-3 text-left">Departement</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${
                agents.length
                  ? agents
                      .map(
                        (a) => `
                <tr>
                  <td class="py-2 px-3 font-mono font-bold text-gisNavy">${esc(a.matricule)}</td>
                  <td class="py-2 px-3 font-semibold">${esc(a.nom_complet)}</td>
                  <td class="py-2 px-3">${esc(a.poste)}</td>
                  <td class="py-2 px-3">${esc(a.departement)}</td>
                </tr>`,
                      )
                      .join("")
                  : `<tr><td colspan="4" class="py-3 px-3 text-center text-slate-400">Selectionnez au moins un agent dans la liste.</td></tr>`
              }
            </tbody>
          </table>
        </div>

        <div class="border border-slate-200 rounded-lg p-4 text-xs space-y-1">
          <div class="text-[10px] font-bold uppercase text-gisNavy">Materiel &amp; Produits Autorises sur Site</div>
          <p class="text-slate-700 leading-relaxed">${esc(materiel)}</p>
        </div>

        <p class="text-xs text-slate-600 leading-relaxed">
          Les autorites administratives, services de securite et responsables de site sont pries d'accorder libre acces et assistance aux agents designes ci-dessus, porteurs de leurs cartes de service GIS en cours de validite.
        </p>
      </div>

      <div class="relative z-10 space-y-6 pt-8">
        <div class="flex items-end justify-between">
          <div class="text-center w-48">
            <div class="text-[10px] font-bold uppercase text-slate-500 mb-10">Visa &amp; Accuse Reception Client</div>
            <div class="border-b border-slate-400"></div>
          </div>
          <div class="text-center w-60 space-y-1">
            <div class="text-[10px] font-bold uppercase text-gisNavy">Pour la Direction Generale</div>
            <div class="flex items-center justify-center gap-3 py-1">
              ${getOfficialStampHTML(74)}
              ${getSignatureDGHTML()}
            </div>
            <div class="text-[10px] font-semibold text-slate-600">General Investment Services</div>
          </div>
        </div>

        <div class="border-t-2 border-gisRed pt-2 text-center text-[9px] text-slate-500">
          ${LEGAL.NAME} — RCCM ${LEGAL.RCCM} | ID. NAT. ${LEGAL.ID_NAT} | IMPOT ${LEGAL.NIF} — ${LEGAL.SLOGAN}
        </div>
      </div>`;
  }

  window.saveMission = async function () {
    const client = document.getElementById("om-client")?.value.trim();
    if (!client) {
      showToast("Nom du client requis.", "error");
      return;
    }
    const selectedMats = Array.from(document.querySelectorAll(".om-agent-chk:checked")).map((c) => c.value);
    const payload = {
      reference: document.getElementById("om-ref")?.value.trim() || getNextLocalRef("GIS-OM"),
      type_doc: "ORDRE_MISSION",
      client_nom: client,
      service_concerne: document.getElementById("om-objet")?.value.trim(),
      agents_ids: selectedMats,
      date_intervention: document.getElementById("om-date-start")?.value || todayISO(0),
      observations: document.getElementById("om-materiel")?.value.trim(),
    };

    if (state.settings.sbUrl && state.settings.sbKey) {
      try {
        const res = await callEdgeFunction("issue-document", { action: "issue_document", ...payload });
        if (res?.document?.reference) {
          payload.reference = res.document.reference;
          document.getElementById("om-ref").value = payload.reference;
          renderMissionPreview();
        }
      } catch (err) {
        showToast("Archive en local (Edge Function : " + err.message + ")", "info");
      }
    }

    state.docs.unshift(payload);
    saveJSON(STORAGE_KEYS.DOCS, state.docs);
    pushActivity(`Ordre de Mission emis : ${payload.reference}`, `${client} (${selectedMats.length} agents)`);
    document.getElementById("om-ref").value = getNextLocalRef("GIS-OM");
    showToast(`Ordre de mission ${payload.reference} archive.`, "success");
  };

  // --------------------------------------------------------------------------
  // 12. MODULE 6 : FICHE D'INTERVENTION TERRAIN (SIGNATURES TACTILES)
  // --------------------------------------------------------------------------
  function initSignaturePad(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#123466";

    let drawing = false;
    let hasInk = false;

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      return {
        x: ((pt.clientX - rect.left) / rect.width) * canvas.width,
        y: ((pt.clientY - rect.top) / rect.height) * canvas.height,
      };
    };

    const start = (e) => {
      drawing = true;
      hasInk = true;
      const p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      e.preventDefault();
    };
    const move = (e) => {
      if (!drawing) return;
      const p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      e.preventDefault();
    };
    const end = () => {
      drawing = false;
    };

    canvas.addEventListener("mousedown", start);
    canvas.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    canvas.addEventListener("touchstart", start, { passive: false });
    canvas.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", end);

    state.sigPads[canvasId] = {
      clear: () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        hasInk = false;
      },
      toDataURL: () => (hasInk ? canvas.toDataURL("image/png") : ""),
    };
  }

  window.clearSignature = function (canvasId) {
    state.sigPads[canvasId]?.clear();
  };

  window.saveAndExportIntervention = async function () {
    const client = document.getElementById("int-client")?.value.trim();
    if (!client) {
      showToast("Veuillez renseigner le nom du client.", "error");
      return;
    }

    const ref = document.getElementById("int-ref")?.value.trim() || getNextLocalRef("GIS-INT");
    const site = document.getElementById("int-site")?.value.trim() || "Kinshasa, RDC";
    const supervisor = document.getElementById("int-supervisor")?.value.trim() || "Superviseur GIS";
    const produits = Array.from(document.querySelectorAll(".int-prod:checked")).map((c) => c.value);
    const obs = document.getElementById("int-obs")?.value.trim() || "Intervention executee conformement au protocole GIS.";
    const reco = document.getElementById("int-reco")?.value.trim() || "";
    const sigClient = state.sigPads["sig-client"]?.toDataURL() || "";
    const sigSup = state.sigPads["sig-sup"]?.toDataURL() || "";

    const record = {
      reference: ref,
      client_nom: client,
      site_adresse: site,
      superviseur_nom: supervisor,
      date_intervention: todayISO(0),
      produits_appliques: produits,
      observations: obs,
      recommandations: reco,
      signature_client_data: sigClient,
      signature_superviseur_data: sigSup,
    };

    if (state.settings.sbUrl && state.settings.sbKey) {
      try {
        const res = await callEdgeFunction("issue-document", { action: "save_intervention", ...record });
        if (res?.intervention?.reference) record.reference = res.intervention.reference;
      } catch (err) {
        showToast("Enregistre localement (Edge Function : " + err.message + ")", "info");
      }
    }

    state.interventions.unshift(record);
    saveJSON(STORAGE_KEYS.INTERVENTIONS, state.interventions);
    pushActivity(`Fiche terrain signee : ${record.reference}`, client);

    const renderBox = document.getElementById("int-pdf-render");
    renderBox.innerHTML = `
      <div class="flex flex-col justify-between h-full space-y-6">
        <div class="space-y-6">
          <div class="flex items-start justify-between border-b-2 border-gisNavy pb-4">
            <div class="w-44">${getGisLogoHTML(false)}</div>
            <div class="text-right">
              <div class="font-display font-extrabold text-base text-gisNavy uppercase">Bon de Passage &amp; Intervention</div>
              <div class="text-xs font-mono font-bold text-gisRed">${esc(record.reference)}</div>
              <div class="text-xs text-slate-500">Date : ${formatDateFR(record.date_intervention)}</div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
            <div><span class="text-slate-500 block">Client / Site</span><strong class="text-gisNavy text-sm">${esc(client)}</strong></div>
            <div><span class="text-slate-500 block">Adresse</span><strong>${esc(site)}</strong></div>
            <div class="col-span-2"><span class="text-slate-500 block">Superviseur GIS</span><strong>${esc(supervisor)}</strong></div>
          </div>

          <div>
            <div class="text-xs font-bold uppercase text-gisNavy mb-2">Operations &amp; Produits Appliques</div>
            <ul class="grid grid-cols-2 gap-2 text-xs">
              ${(produits.length ? produits : ["Intervention standard GIS"]).map((p) => `<li class="p-2 rounded border border-slate-200 bg-white font-medium text-slate-800">• ${esc(p)}</li>`).join("")}
            </ul>
          </div>

          <div class="grid grid-cols-2 gap-4 text-xs">
            <div class="p-3 rounded-lg border border-slate-200">
              <div class="font-bold text-gisNavy uppercase text-[10px] mb-1">Observations Techniques</div>
              <p class="text-slate-700 leading-relaxed">${esc(obs)}</p>
            </div>
            <div class="p-3 rounded-lg border border-red-200 bg-red-50/40">
              <div class="font-bold text-gisRed uppercase text-[10px] mb-1">Consignes de Securite</div>
              <p class="text-slate-700 leading-relaxed">${esc(reco)}</p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-6 pt-4">
            <div class="border border-slate-200 rounded-lg p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-gisNavy mb-2">Signature Client (Bon pour execution)</div>
              ${sigClient ? `<img src="${sigClient}" class="h-24 mx-auto object-contain">` : `<div class="h-24 flex items-center justify-center text-xs text-slate-400">Non signee</div>`}
            </div>
            <div class="border border-slate-200 rounded-lg p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-gisNavy mb-2">Signature Superviseur GIS</div>
              ${sigSup ? `<img src="${sigSup}" class="h-24 mx-auto object-contain">` : `<div class="h-24 flex items-center justify-center text-xs text-slate-400">Non signee</div>`}
            </div>
          </div>
        </div>

        <div class="border-t-2 border-gisRed pt-2 text-center text-[9px] text-slate-500">
          ${LEGAL.NAME} — RCCM ${LEGAL.RCCM} | ID. NAT. ${LEGAL.ID_NAT} | IMPOT ${LEGAL.NIF} — ${esc(state.settings.telephones)}
        </div>
      </div>`;

    await exportElementPDF("int-pdf-render", `GIS-Intervention-${record.reference}`, "portrait");
    document.getElementById("int-ref").value = getNextLocalRef("GIS-INT");
  };

  // --------------------------------------------------------------------------
  // 13. MODULE 7 : KIT DIGITAL (SIGNATURE EMAIL & WHATSAPP 1080x1080)
  // --------------------------------------------------------------------------
  function buildEmailSignatureHTML() {
    const name = document.getElementById("sig-name")?.value.trim() || "Merveille K.";
    const role = document.getElementById("sig-role")?.value.trim() || "Direction";
    const phone = document.getElementById("sig-phone")?.value.trim() || state.settings.telephones;
    const email = document.getElementById("sig-email")?.value.trim() || state.settings.email_officiel;

    return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#0F172A;max-width:520px;border-collapse:collapse;">
      <tr>
        <td style="padding-right:16px;border-right:3px solid #DC141E;vertical-align:middle;">
          <div style="font-family:Montserrat,Arial,sans-serif;font-weight:900;font-size:28px;color:#DC141E;letter-spacing:2px;line-height:1;">GIS</div>
          <div style="font-size:8px;font-weight:700;color:#123466;letter-spacing:0.6px;margin-top:4px;">GENERAL INVESTMENT SERVICES</div>
        </td>
        <td style="padding-left:16px;vertical-align:middle;">
          <div style="font-size:15px;font-weight:700;color:#123466;">${esc(name)}</div>
          <div style="font-size:12px;font-weight:600;color:#DC141E;margin-bottom:6px;">${esc(role)}</div>
          <div style="font-size:11px;color:#334155;line-height:1.5;">
            Tel : <a href="tel:${esc(phone)}" style="color:#123466;text-decoration:none;font-weight:600;">${esc(phone)}</a><br/>
            Email : <a href="mailto:${esc(email)}" style="color:#123466;text-decoration:none;">${esc(email)}</a> | ${esc(state.settings.site_web)}<br/>
            ${esc(state.settings.adresse_siege)}
          </div>
          <div style="font-size:9.5px;color:#64748B;margin-top:6px;padding-top:5px;border-top:1px solid #E2E8F0;">
            Nettoyage • Desinfection • Desinsectisation • Deratisation • Abattage d'arbres<br/>
            <em>${LEGAL.SLOGAN}</em>
          </div>
        </td>
      </tr>
    </table>`;
  }

  function renderEmailSignature() {
    const el = document.getElementById("email-sig-preview");
    if (el) el.innerHTML = buildEmailSignatureHTML();
  }

  window.copyEmailSignatureRich = async function () {
    const html = buildEmailSignatureHTML();
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        const blob = new Blob([html], { type: "text/html" });
        const textBlob = new Blob([html.replace(/<[^>]+>/g, " ")], { type: "text/plain" });
        await navigator.clipboard.write([new ClipboardItem({ "text/html": blob, "text/plain": textBlob })]);
        showToast("Signature copiee ! Collez directement (Ctrl+V) dans Gmail ou Outlook.", "success");
        return;
      }
      await navigator.clipboard.writeText(html);
      showToast("HTML de la signature copie dans le presse-papiers.", "success");
    } catch {
      showToast("Copie bloquee par le navigateur. Utilisez le bouton Copier Code HTML.", "info");
    }
  };

  window.copyEmailSignatureHTML = async function () {
    await navigator.clipboard.writeText(buildEmailSignatureHTML());
    showToast("Code source HTML de la signature copie.", "success");
  };

  function renderWhatsAppPoster() {
    const box = document.getElementById("wa-poster-box");
    if (!box) return;
    const service = document.getElementById("wa-service")?.value || "Nettoyage Professionnel";
    const theme = document.getElementById("wa-theme")?.value || "navy";
    const headline = document.getElementById("wa-headline")?.value.trim() || "Qualite & Rigueur GIS";
    const bullets = (document.getElementById("wa-bullets")?.value || "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const cta = document.getElementById("wa-cta")?.value.trim() || "Contactez-nous";

    const isNavy = theme === "navy";
    const isRed = theme === "red";
    const bgClass = isNavy ? "bg-gisNavy text-white" : isRed ? "bg-gisRed text-white" : "bg-white text-slate-900 border border-slate-200";
    const pillClass = isNavy ? "bg-gisRed text-white" : isRed ? "bg-gisNavy text-white" : "bg-gisNavy text-white";

    box.innerHTML = `
      <div class="w-full h-full ${bgClass} p-8 flex flex-col justify-between relative">
        <div class="flex items-center justify-between">
          <div class="${isNavy || isRed ? "bg-white rounded-xl px-3.5 py-2 w-40 shadow" : "w-40"}">${getGisLogoHTML(false)}</div>
          <span class="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${pillClass}">Kinshasa • RDC</span>
        </div>

        <div class="space-y-4">
          <div class="inline-block text-xs font-extrabold uppercase tracking-[0.2em] ${isNavy ? "text-red-300" : isRed ? "text-slate-100" : "text-gisRed"}">${esc(service)}</div>
          <div class="font-display font-black text-3xl leading-tight ${isNavy || isRed ? "text-white" : "text-gisNavy"}">${esc(headline)}</div>
          <ul class="space-y-2 pt-1">
            ${bullets
              .map(
                (b) => `
              <li class="flex items-center gap-2.5 text-sm font-medium ${isNavy || isRed ? "text-slate-100" : "text-slate-700"}">
                <span class="w-2 h-2 rounded-full shrink-0 ${isRed ? "bg-gisNavy" : "bg-gisRed"}"></span>
                <span>${esc(b)}</span>
              </li>`,
              )
              .join("")}
          </ul>
        </div>

        <div class="rounded-xl p-4 flex items-center justify-between ${isNavy ? "bg-white text-gisNavy" : isRed ? "bg-gisNavy text-white" : "bg-gisNavy text-white"}">
          <div>
            <div class="text-[10px] font-bold uppercase tracking-wider opacity-80">${esc(cta)}</div>
            <div class="font-display font-extrabold text-sm mt-0.5">${esc(state.settings.telephones)}</div>
          </div>
          <div class="text-right text-[10px] opacity-85">
            <div>${esc(state.settings.email_officiel)}</div>
            <div>${esc(state.settings.site_web)}</div>
          </div>
        </div>
      </div>`;
  }

  window.exportWhatsAppPoster = async function () {
    try {
      const box = document.getElementById("wa-poster-box");
      const canvas = await window.html2canvas(box, { scale: 2, useCORS: true, backgroundColor: "#FFFFFF" });
      const link = document.createElement("a");
      link.download = "GIS-Visuel-WhatsApp-1080x1080.png";
      link.href = canvas.toDataURL("image/png", 1.0);
      link.click();
      showToast("Visuel carre 1080x1080 px telecharge.", "success");
    } catch (e) {
      showToast("Erreur export visuel : " + e.message, "error");
    }
  };

  // --------------------------------------------------------------------------
  // 14. MODULE 8 : BASE AGENTS & PLANCHE D'IMPRESSION A4 (BATCH PRINT)
  // --------------------------------------------------------------------------
  function renderStaffTable() {
    const tbody = document.getElementById("staff-table-body");
    if (!tbody) return;
    const q = (document.getElementById("staff-search")?.value || "").trim().toLowerCase();

    const rows = state.staff.filter(
      (s) =>
        !q ||
        s.nom_complet.toLowerCase().includes(q) ||
        s.matricule.toLowerCase().includes(q) ||
        (s.poste || "").toLowerCase().includes(q),
    );

    const countEl = document.getElementById("batch-count");
    if (countEl) countEl.textContent = state.selectedBatch.size;

    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-400">Aucun agent trouve.</td></tr>`;
      return;
    }

    tbody.innerHTML = rows
      .map((s) => {
        const badgeCls =
          s.statut === "ACTIF"
            ? "bg-emerald-100 text-emerald-800"
            : s.statut === "SUSPENDU"
            ? "bg-red-100 text-red-700"
            : "bg-amber-100 text-amber-800";
        const checked = state.selectedBatch.has(s.matricule) ? "checked" : "";
        return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3"><input type="checkbox" ${checked} onchange="toggleStaffBatch('${esc(s.matricule)}', this.checked)" class="accent-gisNavy"></td>
          <td class="py-2.5 px-3">
            <div class="flex items-center gap-2.5">
              ${
                s.photo_url
                  ? `<img src="${s.photo_url}" class="w-8 h-8 rounded-full object-cover border border-slate-200">`
                  : `<div class="w-8 h-8 rounded-full bg-gisNavy/10 text-gisNavy font-bold flex items-center justify-center text-[11px]">${esc(getInitials(s.nom_complet))}</div>`
              }
              <div>
                <div class="font-semibold text-slate-800">${esc(s.nom_complet)}</div>
                <div class="text-[10px] text-slate-500">${esc(s.telephone || "")}</div>
              </div>
            </div>
          </td>
          <td class="py-2.5 px-3 font-mono font-bold text-gisNavy">${esc(s.matricule)}</td>
          <td class="py-2.5 px-3">
            <div class="font-medium text-slate-800">${esc(s.poste)}</div>
            <div class="text-[10px] text-slate-500">${esc(s.departement)}</div>
          </td>
          <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeCls}">${esc(s.statut)}</span></td>
          <td class="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
            <button onclick="loadStaffIntoBadge('${esc(s.matricule)}')" class="px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-gisNavy hover:bg-slate-100">Editer</button>
            <button onclick="previewVerifyMatricule('${esc(s.matricule)}')" class="px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">QR</button>
            <button onclick="toggleStaffStatus('${esc(s.matricule)}')" class="px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold ${s.statut === "ACTIF" ? "text-gisRed" : "text-emerald-700"} hover:bg-slate-100">
              ${s.statut === "ACTIF" ? "Suspendre" : "Activer"}
            </button>
          </td>
        </tr>`;
      })
      .join("");
  }

  window.toggleStaffBatch = function (matricule, checked) {
    if (checked) {
      if (state.selectedBatch.size >= 8) {
        showToast("Maximum 8 cartes par planche A4.", "info");
        renderStaffTable();
        return;
      }
      state.selectedBatch.add(matricule);
    } else {
      state.selectedBatch.delete(matricule);
    }
    document.getElementById("batch-count").textContent = state.selectedBatch.size;
  };

  window.toggleAllStaffSelection = function (checked) {
    state.selectedBatch.clear();
    if (checked) {
      state.staff.slice(0, 8).forEach((s) => state.selectedBatch.add(s.matricule));
    }
    renderStaffTable();
  };

  window.loadStaffIntoBadge = function (matricule) {
    const s = state.staff.find((x) => x.matricule === matricule);
    if (!s) return;
    document.getElementById("badge-matricule").value = s.matricule;
    document.getElementById("badge-name").value = s.nom_complet;
    document.getElementById("badge-role").value = s.poste;
    document.getElementById("badge-dept").value = s.departement;
    document.getElementById("badge-phone").value = s.telephone || "";
    document.getElementById("badge-status").value = s.statut || "ACTIF";
    document.getElementById("badge-expiry").value = s.date_expiration || "2027-12-31";
    state.badgePhoto.dataUrl = s.photo_url || "";
    state.badgePhoto.x = 0;
    state.badgePhoto.y = 0;
    state.badgePhoto.zoom = 100;
    switchTab("badge");
    showToast(`Agent ${s.matricule} charge dans l'editeur.`, "info");
  };

  window.toggleStaffStatus = async function (matricule) {
    if (!state.isDirectionMode) {
      openPinModal();
      showToast("Acces Direction Generale requis pour modifier le statut d'un badge.", "info");
      return;
    }
    const s = state.staff.find((x) => x.matricule === matricule);
    if (!s) return;
    s.statut = s.statut === "ACTIF" ? "SUSPENDU" : "ACTIF";
    saveJSON(STORAGE_KEYS.STAFF, state.staff);
    renderStaffTable();
    renderDashboard();

    if (state.settings.sbUrl && state.settings.sbKey) {
      try {
        await callEdgeFunction("issue-document", { action: "set_staff_status", matricule: s.matricule, statut: s.statut });
      } catch (err) {
        showToast("Statut modifie en local (Supabase : " + err.message + ")", "info");
      }
    }
    showToast(`Statut de ${s.matricule} passe a ${s.statut}.`, "success");
  };

  window.generateBatchPrintA4 = async function () {
    const selected = state.staff.filter((s) => state.selectedBatch.has(s.matricule));
    if (selected.length === 0) {
      showToast("Selectionnez au moins un agent dans le tableau.", "error");
      return;
    }

    const sheet = document.getElementById("batch-a4-sheet");
    sheet.innerHTML = `
      <div class="mb-4 flex items-center justify-between border-b border-slate-300 pb-2 text-xs">
        <strong class="text-gisNavy uppercase">Planche d'Impression A4 — Badges PVC CR80 (${selected.length} cartes)</strong>
        <span class="text-slate-500">General Investment Services — Decoupe selon pointilles</span>
      </div>
      <div class="grid grid-cols-2 gap-5">
        ${selected
          .map(
            (s) => `
          <div class="border border-dashed border-slate-400 p-1.5">
            <div class="w-full h-[218px] border border-slate-200 rounded-lg overflow-hidden flex bg-white">
              <div class="w-[36%] bg-gisNavy p-3 flex flex-col items-center justify-between text-center text-white">
                <div class="w-20">${getGisLogoHTML(true)}</div>
                <div class="w-16 h-20 rounded bg-white overflow-hidden border border-white flex items-center justify-center text-gisNavy font-bold text-sm">
                  ${s.photo_url ? `<img src="${s.photo_url}" class="w-full h-full object-cover">` : esc(getInitials(s.nom_complet))}
                </div>
                <div class="font-mono text-[9px] font-bold bg-gisRed px-1.5 py-0.5 rounded">${esc(s.matricule)}</div>
              </div>
              <div class="flex-1 p-3 flex flex-col justify-between">
                <div class="border-b border-slate-200 pb-1">
                  <div class="text-[8px] font-bold uppercase text-gisRed">Carte de Service Officielle</div>
                  <div class="text-[9px] text-slate-500">General Investment Services</div>
                </div>
                <div>
                  <div class="font-display font-extrabold text-xs text-gisNavy uppercase leading-tight">${esc(s.nom_complet)}</div>
                  <div class="text-[10px] font-bold text-gisRed mt-0.5">${esc(s.poste)}</div>
                  <div class="text-[9px] text-slate-600">${esc(s.departement)}</div>
                </div>
                <div class="text-[8.5px] text-slate-500 border-t border-slate-100 pt-1">
                  Valide jusqu'au : <strong class="text-slate-800">${formatDateFR(s.date_expiration)}</strong>
                </div>
              </div>
            </div>
          </div>`,
          )
          .join("")}
      </div>`;

    await exportElementPDF("batch-a4-sheet", `GIS-Planche-Badges-${selected.length}x`, "portrait");
  };

  // --------------------------------------------------------------------------
  // 15. MODULE 9 : PORTAIL PUBLIC DE VERIFICATION TERRAIN (#verifier)
  // --------------------------------------------------------------------------
  async function checkPublicVerifyHash() {
    const hash = window.location.hash || "";
    if (!hash.startsWith("#verifier")) {
      document.getElementById("public-verify-view").classList.add("hidden");
      document.getElementById("studio-app").classList.remove("hidden");
      return;
    }

    document.getElementById("studio-app").classList.add("hidden");
    document.getElementById("public-verify-view").classList.remove("hidden");

    const qIdx = hash.indexOf("?");
    const params = new URLSearchParams(qIdx >= 0 ? hash.slice(qIdx + 1) : "");
    const matricule = (params.get("matricule") || "").trim().toUpperCase();
    await renderPublicVerification(matricule);
  }

  async function renderPublicVerification(matricule) {
    const banner = document.getElementById("verify-status-banner");
    const body = document.getElementById("verify-body");
    const callBtn = document.getElementById("verify-call-btn");
    if (callBtn) {
      const firstPhone = (state.settings.telephones || "+243991599600").split("/")[0].replace(/\s+/g, "");
      callBtn.href = `tel:${firstPhone}`;
    }

    if (!matricule) {
      banner.className = "px-6 py-3.5 text-center font-bold text-sm uppercase bg-amber-100 text-amber-800";
      banner.textContent = "Matricule non specifie";
      body.innerHTML = `
        <div class="space-y-3 text-center">
          <p class="text-xs text-slate-600">Saisissez le matricule inscrit sur la carte de service GIS :</p>
          <div class="flex gap-2">
            <input id="manual-verif-input" type="text" placeholder="Ex: GIS-2026-001" class="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono uppercase">
            <button onclick="previewVerifyMatricule(document.getElementById('manual-verif-input').value)" class="btn-gis px-4 py-2 rounded-lg bg-gisNavy text-white text-xs font-semibold">Verifier</button>
          </div>
        </div>`;
      return;
    }

    let agent = null;
    let status = "INTROUVABLE";

    // 1. Appel prioritaire a l'Edge Function Supabase verify-badge si configuree
    if (state.settings.sbUrl && state.settings.sbKey) {
      try {
        const res = await callEdgeFunction("verify-badge", `?matricule=${encodeURIComponent(matricule)}`, "GET");
        if (res?.found && res?.agent) {
          agent = res.agent;
          status = res.status;
        }
      } catch {
        // Fallback transparent sur la base locale
      }
    }

    // 2. Fallback local si non trouve via cloud ou hors ligne
    if (!agent) {
      const localFound = state.staff.find((s) => s.matricule.toUpperCase() === matricule);
      if (localFound) {
        agent = localFound;
        const expired = localFound.date_expiration && localFound.date_expiration < todayISO(0);
        if (localFound.statut === "SUSPENDU") status = "SUSPENDU";
        else if (localFound.statut === "EXPIRE" || expired) status = "EXPIRE";
        else status = "VALIDE";
      }
    }

    if (!agent) {
      banner.className = "px-6 py-3.5 text-center font-bold text-sm uppercase bg-gisRed text-white";
      banner.textContent = "Badge Inconnu / Non Reconnu";
      body.innerHTML = `
        <div class="text-center space-y-3">
          <div class="font-mono font-bold text-lg text-gisRed">${esc(matricule)}</div>
          <p class="text-xs text-slate-600 leading-relaxed">
            Ce matricule ne correspond a aucun agent enregistre chez <strong>General Investment Services</strong>. Veuillez contacter immediatement la Direction Generale.
          </p>
        </div>`;
      return;
    }

    const isOk = status === "VALIDE";
    banner.className = isOk
      ? "px-6 py-3.5 text-center font-bold text-sm uppercase bg-emerald-600 text-white"
      : "px-6 py-3.5 text-center font-bold text-sm uppercase bg-gisRed text-white";
    banner.textContent = isOk ? "Agent Actif — Badge Authentique" : `Alerte : Badge ${status}`;

    body.innerHTML = `
      <div class="flex flex-col items-center text-center space-y-3">
        <div class="w-24 h-24 rounded-xl overflow-hidden border-[3px] ${isOk ? "border-emerald-600" : "border-gisRed"} bg-slate-100 flex items-center justify-center">
          ${
            agent.photo_url
              ? `<img src="${agent.photo_url}" class="w-full h-full object-cover">`
              : `<span class="font-display font-extrabold text-2xl text-gisNavy">${esc(getInitials(agent.nom_complet))}</span>`
          }
        </div>
        <div>
          <div class="font-display font-extrabold text-lg text-gisNavy">${esc(agent.nom_complet)}</div>
          <div class="text-xs font-bold text-gisRed">${esc(agent.poste)}</div>
          <div class="text-xs text-slate-500 mt-0.5">${esc(agent.departement)}</div>
        </div>
        <div class="w-full grid grid-cols-2 gap-2 pt-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div>
            <div class="text-[10px] uppercase text-slate-500">Matricule</div>
            <div class="font-mono font-bold text-gisNavy">${esc(agent.matricule)}</div>
          </div>
          <div>
            <div class="text-[10px] uppercase text-slate-500">Validite</div>
            <div class="font-bold text-slate-800">${formatDateFR(agent.date_expiration)}</div>
          </div>
        </div>
      </div>`;
  }

  window.previewVerifyMatricule = function (matricule) {
    window.location.hash = `#verifier?matricule=${encodeURIComponent(String(matricule || "").trim().toUpperCase())}`;
  };

  window.openPublicVerifyTest = function () {
    const first = state.staff[0]?.matricule || "GIS-2026-001";
    window.previewVerifyMatricule(first);
  };

  window.exitPublicVerify = function () {
    window.location.hash = "";
    checkPublicVerifyHash();
  };

  // --------------------------------------------------------------------------
  // 16. INITIALISATION AU CHARGEMENT DU DOM
  // --------------------------------------------------------------------------
  document.addEventListener("DOMContentLoaded", () => {
    refreshStaticLogos();
    initSupabaseClient();

    // Navigation
    document.querySelectorAll(".nav-item[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Dates & references par defaut
    document.getElementById("cert-ref").value = getNextLocalRef("GIS-3D");
    document.getElementById("cert-date").value = todayISO(0);
    document.getElementById("cert-next").value = todayISO(90);
    document.getElementById("om-ref").value = getNextLocalRef("GIS-OM");
    document.getElementById("om-date-start").value = todayISO(0);
    document.getElementById("om-date-end").value = todayISO(1);
    document.getElementById("int-ref").value = getNextLocalRef("GIS-INT");

    // Ecouteurs temps reel Badge
    ["badge-orientation", "badge-theme", "badge-matricule", "badge-status", "badge-name", "badge-role", "badge-dept", "badge-phone", "badge-expiry"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", renderBadge);
      document.getElementById(id)?.addEventListener("change", renderBadge);
    });

    document.getElementById("badge-photo-input")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.badgePhoto.dataUrl = reader.result;
        state.badgePhoto.x = 0;
        state.badgePhoto.y = 0;
        renderBadge();
      };
      reader.readAsDataURL(file);
    });

    document.getElementById("badge-photo-zoom")?.addEventListener("input", (e) => {
      state.badgePhoto.zoom = parseInt(e.target.value, 10) || 100;
      const img = document.getElementById("badge-photo-img");
      if (img) img.style.transform = `translate(${state.badgePhoto.x}px, ${state.badgePhoto.y}px) scale(${state.badgePhoto.zoom / 100})`;
    });

    // Ecouteurs Carte de Visite
    ["bc-theme", "bc-name", "bc-title", "bc-phone", "bc-phone2", "bc-email", "bc-web", "bc-address"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", renderBusinessCard);
      document.getElementById(id)?.addEventListener("change", renderBusinessCard);
    });

    // Ecouteurs Certificat 3D
    ["cert-format", "cert-ref", "cert-client", "cert-site", "cert-date", "cert-next", "cert-supervisor"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", renderCert3D);
      document.getElementById(id)?.addEventListener("change", renderCert3D);
    });
    document.querySelectorAll(".cert-svc").forEach((c) => c.addEventListener("change", renderCert3D));

    // Ecouteurs Ordre de Mission
    ["om-ref", "om-client", "om-objet", "om-date-start", "om-date-end", "om-materiel"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", renderMissionPreview);
      document.getElementById(id)?.addEventListener("change", renderMissionPreview);
    });

    // Ecouteurs Kit Digital
    ["sig-name", "sig-role", "sig-phone", "sig-email"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", renderEmailSignature);
    });
    ["wa-service", "wa-theme", "wa-headline", "wa-bullets", "wa-cta"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", renderWhatsAppPoster);
      document.getElementById(id)?.addEventListener("change", renderWhatsAppPoster);
    });

    // Recherche Base Agents
    document.getElementById("staff-search")?.addEventListener("input", renderStaffTable);

    // Uploads Parametres
    bindFileToSetting("set-logo-file", "logoCustom");
    bindFileToSetting("set-stamp-file", "stampPng");
    bindFileToSetting("set-sig-file", "signaturePng");

    // Pads de signature tactile
    initSignaturePad("sig-client");
    initSignaturePad("sig-sup");

    // Rendus initiaux
    renderDashboard();
    renderBadge();
    renderBusinessCard();
    renderCert3D();
    renderMissionStaffPicker();
    renderMissionPreview();
    renderEmailSignature();
    renderWhatsAppPoster();
    renderStaffTable();

    // Routage #verifier
    window.addEventListener("hashchange", checkPublicVerifyHash);
    checkPublicVerifyHash();
  });
})();
