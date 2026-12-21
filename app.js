(function () {
  const USERS_KEY = 'mitybos_lt_users_v3';
  const ACTIVE_USER_KEY = 'mitybos_lt_active_user_v3';
  const DAYS = ['Pr', 'An', 'Tr', 'Kt', 'Pn', 'Št', 'Sk'];

  let DB = window.SEED_DATA;

  // ---------- USER STORAGE & AUTH ----------
  function getAllUsers() {
    try {
      return JSON.parse(localStorage.getItem(USERS_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveAllUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function simpleHash(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) - h) + str.charCodeAt(i);
      h |= 0;
    }
    return 'h_' + Math.abs(h).toString(36);
  }

  const FAMILY_DISLIKES_OPTIONS = [
    { id: 'salmon', label: '🐟 Lašiša' },
    { id: 'tuna', label: '🐟 Tunas' },
    { id: 'cod', label: '🐟 Menkė' },
    { id: 'pork_loin', label: '🥩 Kiauliena' },
    { id: 'beef_mince', label: '🥩 Jautiena' },
    { id: 'mushrooms', label: '🍄 Grybai' },
    { id: 'broccoli', label: '🥦 Brokoliai' },
    { id: 'spinach', label: '🥬 Špinatai' },
    { id: 'cabbage', label: '🥬 Kopūstai' },
    { id: 'beans', label: '🫘 Pupelės' },
    { id: 'cottage_cheese', label: '🧀 Varškė' },
    { id: 'cheese', label: '🧀 Sūris' },
    { id: 'tofu', label: '⬜ Tofu' },
    { id: 'nuts', label: '🥜 Riešutai' }
  ];

  function ensureFamilyStruct(uData) {
    if (!uData) return;
    if (!uData.family) {
      uData.family = { enabled: false, code: null, name: '', myPortionSize: 1, members: [] };
    }
    if (uData.family.code === undefined) uData.family.code = null;
    if (uData.family.name === undefined) uData.family.name = '';
    if (!uData.family.myPortionSize) uData.family.myPortionSize = 1;
    if (!Array.isArray(uData.family.members)) uData.family.members = [];
  }

  function getFamilyExcluded(uData) {
    if (!uData) return [];
    const set = new Set(uData.profile && uData.profile.excluded ? uData.profile.excluded : []);
    if (uData.family && uData.family.enabled) {
      for (const m of (uData.family.members || [])) {
        for (const ex of (m.excluded || [])) set.add(ex);
      }
    }
    return Array.from(set);
  }

  function getFamilyDinnerPortions(uData, dayIdx = null) {
    if (!uData || !uData.family || !uData.family.enabled) return 1;
    const myEmail = (ui.activeUserEmail || '').toLowerCase();
    const mySkipped = (dayIdx !== null && isMyDinnerSkipped(dayIdx));
    let total = 0;
    let countedMe = false;
    for (const m of (uData.family.members || [])) {
      if (m.email && m.email.toLowerCase() === myEmail) {
        total += mySkipped ? 0 : Number(uData.family.myPortionSize || m.portionSize || 1);
        countedMe = true;
      } else {
        total += Number(m.portionSize || 1);
      }
    }
    if (!countedMe) total += mySkipped ? 0 : Number(uData.family.myPortionSize || 1);
    return Math.max(0.5, Math.round(total * 2) / 2);
  }

  function getFamilyMembersWithMe(uData, dayIdx = null) {
    if (!uData || !uData.family || !uData.family.enabled) return [];
    const myEmail = (ui.activeUserEmail || '').toLowerCase();
    const mySkipped = (dayIdx !== null && isMyDinnerSkipped(dayIdx));
    const list = [{
      name: uData.name || 'Tu',
      isMe: true,
      portionSize: mySkipped ? 0 : Number(uData.family.myPortionSize || 1),
      skipped: mySkipped
    }];
    for (const m of (uData.family.members || [])) {
      if (m.email && m.email.toLowerCase() === myEmail) continue;
      list.push({
        name: m.name || 'Narys',
        isMe: false,
        portionSize: Number(m.portionSize || 1),
        skipped: false
      });
    }
    return list;
  }

  function getRecipeConflictsForFamily(recipe, uData) {
    if (!uData || !uData.family || !uData.family.enabled) return [];
    const conflicts = [];
    const ingIds = recipe.ingredients.map(i => i.productId);
    const myEmail = (ui.activeUserEmail || '').toLowerCase();
    const userEx = (uData.profile && uData.profile.excluded) || [];
    if (ingIds.some(id => userEx.includes(id))) {
      conflicts.push(uData.name || 'Tu');
    }
    for (const m of (uData.family.members || [])) {
      if (m.email && m.email.toLowerCase() === myEmail) continue;
      if (ingIds.some(id => (m.excluded || []).includes(id))) {
        conflicts.push(m.name);
      }
    }
    return conflicts;
  }

  function generateFamilyCode() {
    return 'SEIMA-' + Math.floor(1000 + Math.random() * 9000);
  }

  function isMyDinnerSkipped(dayIdx) {
    if (!userData || !userData.dayLogs) return false;
    return userData.dayLogs[`${dayIdx}_Vakarienė_skip_dinner`] === true;
  }

  function getEffectiveMyFamilyPortion(dayIdx) {
    if (!userData || !userData.family || !userData.family.enabled) return 1;
    if (isMyDinnerSkipped(dayIdx)) return 0;
    return Number(userData.family.myPortionSize || 1);
  }

  function buildDefaultWeekPlan(excludedIds = [], seedOffset = 0, familyDinnerExcluded = null, dinnerPortions = null, profileObj = null) {
    const isAllowed = (r, exList) => !r.ingredients.some(i => exList.includes(i.productId));
    const byType = (type, exList) => {
      const filtered = DB.recipes.filter(r => r.mealType === type && isAllowed(r, exList));
      return filtered.length ? filtered : DB.recipes.filter(r => r.mealType === type);
    };
    const bList = byType('Pusryčiai', excludedIds);
    const lList = byType('Pietūs', excludedIds);
    const dList = byType('Vakarienė', familyDinnerExcluded !== null ? familyDinnerExcluded : excludedIds);
    const sList = byType('Užkandis', excludedIds);

    const week = {};
    for (let i = 0; i < 7; i++) {
      const bRec = bList[(i + seedOffset) % bList.length];
      const lRec = lList[(i + seedOffset) % lList.length];
      const dRec = dList[(i + seedOffset) % dList.length];
      const sRec = sList[(i + seedOffset) % sList.length];
      week[i] = {
        Pusryčiai: { recipeId: bRec.id, portions: profileObj ? calcPersonalizedPortions(bRec, profileObj, 'Pusryčiai') : 1, customGrams: {}, swapped: {} },
        Pietūs:    { recipeId: lRec.id, portions: profileObj ? calcPersonalizedPortions(lRec, profileObj, 'Pietūs') : 1, customGrams: {}, swapped: {} },
        Vakarienė: { recipeId: dRec.id, portions: dinnerPortions !== null ? dinnerPortions : (profileObj ? calcPersonalizedPortions(dRec, profileObj, 'Vakarienė') : 1), customGrams: {}, swapped: {} },
        Užkandis:  { recipeId: sRec.id, portions: profileObj ? calcPersonalizedPortions(sRec, profileObj, 'Užkandis') : 1, customGrams: {}, swapped: {} }
      };
    }
    return week;
  }

  function createEmptyUserData(name) {
    return {
      name: name || 'Vartotojas',
      onboarded: false,
      onboardingStep: 1,
      profile: {
        goal: 'Numesti svorio',
        gender: 'male',       // male | female
        age: 20,
        weight: 80,           // kg
        height: 185,          // cm
        activity: 'moderate', // sedentary | light | moderate | active | very_active
        stores: ['maxima', 'lidl'],
        hasLoyalty: true,
        weeklyBudget: 65,
        snacksPerDay: 1,
        excluded: [],
        equipment: ['Viryklė', 'Karšto oro gruzdintuvė']
      },
      weekPlan: buildDefaultWeekPlan([], 0),
      dayLogs: {},
      checkedItems: {},
      favorites: [],
      savedDiets: [], // [{ id, date, label, profile, weekPlan }]
      family: { enabled: false, members: [] },
      shopMode: 'single',
      lastSaved: new Date().toISOString()
    };
  }

  // Runtime UI state
  let ui = {
    authMode: 'login', // login | register
    authError: '',
    activeUserEmail: localStorage.getItem(ACTIVE_USER_KEY) || null,
    activeTab: 'planas', // planas | receptai | krepselis | akcijos | profilis
    activeDay: 0,
    discountStoreFilter: 'all',
    recipeSearch: '',
    recipeFilter: 'Visi',
    activeRecipeModal: null,      // { mode: 'plan'|'browse', slot?, recipeId? }
    activeIngredientModal: null,  // { slot, origProductId, currentProductId }
    activeSwapModal: null,        // slot
    activeDealRecipesModal: null, // productId
    swapSearch: '',
    swapFilter: 'Visi',
    liveSource: 'seed',
    toast: ''
  };

  let userData = null;

  function loadCurrentUser() {
    if (!ui.activeUserEmail) {
      userData = null;
      return;
    }
    const users = getAllUsers();
    if (!users[ui.activeUserEmail]) {
      ui.activeUserEmail = null;
      localStorage.removeItem(ACTIVE_USER_KEY);
      userData = null;
      return;
    }
    userData = users[ui.activeUserEmail].data;
    if (!userData.weekPlan) userData.weekPlan = buildDefaultWeekPlan(userData.profile.excluded, 0);
    if (!userData.savedDiets) userData.savedDiets = [];
    ensureFamilyStruct(userData);
    ensureBiometrics(userData);
  }

  function persistUserData() {
    if (!ui.activeUserEmail || !userData) return;
    userData.lastSaved = new Date().toISOString();
    const users = getAllUsers();
    if (users[ui.activeUserEmail]) {
      users[ui.activeUserEmail].data = userData;
      saveAllUsers(users);
    }
    syncCloudUserData('save');
  }

  function showToast(msg) {
    ui.toast = msg;
    render();
    setTimeout(() => {
      if (ui.toast === msg) {
        ui.toast = '';
        render();
      }
    }, 2400);
  }

  function saveDietSnapshot(customLabel) {
    if (!userData) return;
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 16).replace('T', ' ');
    const snap = {
      id: 'd_' + Date.now(),
      date: dateStr,
      label: customLabel || `${userData.profile.goal} (${userData.profile.weeklyBudget} €/sav.)`,
      profile: structuredClone(userData.profile),
      weekPlan: structuredClone(userData.weekPlan)
    };
    userData.savedDiets.unshift(snap);
    if (userData.savedDiets.length > 15) userData.savedDiets.pop();
    persistUserData();
  }

  // ---------- SUPABASE CLOUD AUTH & SYNC ----------
  function hasCloudConfig() {
    const cfg = window.APP_CONFIG;
    return Boolean(cfg && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  }

  async function cloudFetchUser(emailKey) {
    if (!hasCloudConfig()) return null;
    const cfg = window.APP_CONFIG;
    const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/user_data?user_key=eq.${encodeURIComponent(emailKey)}&select=payload`, {
      headers: {
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error('Cloud fetch failed: ' + res.status);
    const rows = await res.json();
    if (!rows.length || !rows[0].payload) return null;
    const p = rows[0].payload;
    // Support both new { passwordHash, recoveryHash, data } and legacy plain userData
    if (p && p.data && p.passwordHash) return p;
    return { passwordHash: null, recoveryHash: null, data: p };
  }

  async function cloudSaveUser(emailKey, userRecord) {
    if (!hasCloudConfig()) return;
    const cfg = window.APP_CONFIG;
    await fetch(`${cfg.SUPABASE_URL}/rest/v1/user_data`, {
      method: 'POST',
      headers: {
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        user_key: emailKey,
        payload: userRecord,
        updated_at: new Date().toISOString()
      })
    });
  }

  async function syncCloudUserData(mode) {
    if (!hasCloudConfig() || !ui.activeUserEmail) return;
    const emailKey = ui.activeUserEmail;
    try {
      const users = getAllUsers();
      if (mode === 'save' && users[emailKey]) {
        await cloudSaveUser(emailKey, users[emailKey]);
      } else if (mode === 'load') {
        const remote = await cloudFetchUser(emailKey);
        if (remote && remote.data) {
          userData = remote.data;
          if (!userData.weekPlan) userData.weekPlan = buildDefaultWeekPlan(userData.profile.excluded, 0);
          if (!userData.savedDiets) userData.savedDiets = [];
    ensureFamilyStruct(userData);
    ensureBiometrics(userData);
          users[emailKey] = {
            passwordHash: remote.passwordHash || (users[emailKey] && users[emailKey].passwordHash) || '',
            recoveryHash: remote.recoveryHash || (users[emailKey] && users[emailKey].recoveryHash) || '',
            data: userData
          };
          saveAllUsers(users);
          render();
        }
      }
    } catch (e) {
      console.warn('Cloud sync praleistas:', e);
    }
  }

  async function cloudFetchFamily(code) {
    if (!hasCloudConfig() || !code) return null;
    const cfg = window.APP_CONFIG;
    const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/families?code=eq.${encodeURIComponent(code.toUpperCase())}&select=*`, {
      headers: {
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error('Family fetch failed: ' + res.status);
    const rows = await res.json();
    return rows.length ? rows[0] : null;
  }

  async function cloudSaveFamily(familyRow) {
    if (!hasCloudConfig() || !familyRow || !familyRow.code) return;
    const cfg = window.APP_CONFIG;
    const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/families`, {
      method: 'POST',
      headers: {
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        code: familyRow.code.toUpperCase(),
        name: familyRow.name || 'Mūsų šeima',
        members: familyRow.members || {},
        dinners: familyRow.dinners || {},
        updated_at: new Date().toISOString()
      })
    });
    if (!res.ok) throw new Error('Family save failed: ' + res.status);
  }

  async function syncFamilyFromCloud(pushMyProfile = false, silent = true) {
    if (!hasCloudConfig() || !userData || !ui.activeUserEmail) return;
    ensureFamilyStruct(userData);
    ensureBiometrics(userData);
    if (!userData.family.code) return;
    try {
      const fam = await cloudFetchFamily(userData.family.code);
      if (!fam) {
        if (!silent) showToast('Šeima su tokiu kodu nerasta.');
        return;
      }
      const membersMap = (fam.members && typeof fam.members === 'object') ? { ...fam.members } : {};
      const myEmail = ui.activeUserEmail.toLowerCase();
      const myEntry = {
        email: myEmail,
        name: userData.name || myEmail.split('@')[0],
        excluded: Array.isArray(userData.profile.excluded) ? userData.profile.excluded : [],
        portionSize: Number(userData.family.myPortionSize || 1)
      };

      const prevJson = JSON.stringify(membersMap[myEmail] || {});
      const nextJson = JSON.stringify(myEntry);
      if (pushMyProfile || prevJson !== nextJson) {
        membersMap[myEmail] = myEntry;
        fam.members = membersMap;
        await cloudSaveFamily(fam);
      }

      userData.family.enabled = true;
      userData.family.name = fam.name || userData.family.name;
      userData.family.members = Object.values(membersMap);

      if (fam.dinners && typeof fam.dinners === 'object' && Object.keys(fam.dinners).length > 0) {
        for (let d = 0; d < 7; d++) {
          if (fam.dinners[d] && userData.weekPlan[d]) {
            userData.weekPlan[d]['Vakarienė'] = structuredClone(fam.dinners[d]);
          }
        }
      }

      const users = getAllUsers();
      if (users[ui.activeUserEmail]) {
        users[ui.activeUserEmail].data = userData;
        saveAllUsers(users);
      }
      render();
      if (!silent) showToast('Šeimos planas atnaujintas!');
    } catch (e) {
      console.warn('Family sync klaida:', e);
      if (!silent) showToast('Nepavyko sinchronizuoti šeimos.');
    }
  }

  async function pushFamilyDinnersToCloud() {
    if (!hasCloudConfig() || !userData || !ui.activeUserEmail) return;
    ensureFamilyStruct(userData);
    ensureBiometrics(userData);
    if (!userData.family.code || !userData.family.enabled) return;
    try {
      const fam = await cloudFetchFamily(userData.family.code);
      if (!fam) return;
      const dinners = {};
      for (let d = 0; d < 7; d++) {
        if (userData.weekPlan[d] && userData.weekPlan[d]['Vakarienė']) {
          dinners[d] = userData.weekPlan[d]['Vakarienė'];
        }
      }
      fam.dinners = dinners;
      const membersMap = (fam.members && typeof fam.members === 'object') ? { ...fam.members } : {};
      const myEmail = ui.activeUserEmail.toLowerCase();
      membersMap[myEmail] = {
        email: myEmail,
        name: userData.name || myEmail.split('@')[0],
        excluded: Array.isArray(userData.profile.excluded) ? userData.profile.excluded : [],
        portionSize: Number(userData.family.myPortionSize || 1)
      };
      fam.members = membersMap;
      await cloudSaveFamily(fam);
    } catch (e) {
      console.warn('Family dinners push klaida:', e);
    }
  }

  async function trySyncSupabasePrices() {
    const cfg = window.APP_CONFIG;
    if (!cfg || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return;
    try {
      const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/store_prices?select=*`, {
        headers: {
          apikey: cfg.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`
        }
      });
      if (!res.ok) return;
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0) {
        let latest = DB.lastUpdated;
        for (const r of rows) {
          if (DB.products[r.product_id]) {
            DB.products[r.product_id].prices[r.store_id] = {
              regular: Number(r.regular_price),
              discount: r.discount_price ? Number(r.discount_price) : null,
              loyalty: Boolean(r.loyalty_required),
              until: r.valid_until
            };
            if (r.updated_at && r.updated_at > latest) latest = r.updated_at.slice(0, 16).replace('T', ' ');
          }
        }
        DB.lastUpdated = latest;
        ui.liveSource = 'supabase';
        render();
      }
    } catch (e) {
      console.warn('Supabase kainų sync praleistas:', e);
    }
  }

  // ---------- HELPERS ----------

  function makeFoodSvg(bg1, bg2, artSvg, badgeText) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="440" viewBox="0 0 800 440">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
        <filter id="sh" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000000" flood-opacity="0.14"/>
        </filter>
      </defs>
      <rect width="800" height="440" fill="url(#bg)"/>
      <circle cx="110" cy="70" r="90" fill="#ffffff" fill-opacity="0.14"/>
      <circle cx="710" cy="380" r="120" fill="#ffffff" fill-opacity="0.12"/>
      <g filter="url(#sh)">${artSvg}</g>
      ${badgeText ? `<rect x="28" y="376" width="210" height="36" rx="18" fill="#1c1917" fill-opacity="0.45"/><text x="133" y="399" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#ffffff">${badgeText}</text>` : ''}
    </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  const FOOD_ART = {
    oatmeal: () => makeFoodSvg('#FEF3C7', '#FDE68A', `
      <ellipse cx="400" cy="235" rx="175" ry="115" fill="#FFFFFF"/>
      <ellipse cx="400" cy="230" rx="145" ry="90" fill="#E7D3B0"/>
      <circle cx="345" cy="215" r="24" fill="#FEF08A" stroke="#EAB308" stroke-width="3"/>
      <circle cx="385" cy="200" r="24" fill="#FEF08A" stroke="#EAB308" stroke-width="3"/>
      <circle cx="425" cy="215" r="24" fill="#FEF08A" stroke="#EAB308" stroke-width="3"/>
      <circle cx="360" cy="255" r="11" fill="#312E81"/>
      <circle cx="390" cy="265" r="11" fill="#312E81"/>
      <circle cx="445" cy="250" r="13" fill="#DC2626"/>
      <circle cx="465" cy="230" r="10" fill="#312E81"/>
      <ellipse cx="415" cy="252" rx="12" ry="7" fill="#92400E" transform="rotate(-20 415 252)"/>
    `, 'Avižinė košė'),

    eggs: () => makeFoodSvg('#FFEDD5', '#FED7AA', `
      <ellipse cx="400" cy="235" rx="175" ry="115" fill="#FFFFFF"/>
      <rect x="275" y="185" width="115" height="95" rx="16" fill="#D97706"/>
      <rect x="285" y="195" width="95" height="75" rx="10" fill="#FDE68A"/>
      <ellipse cx="332" cy="232" rx="34" ry="24" fill="#65A30D"/>
      <circle cx="455" cy="215" r="46" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="3"/>
      <circle cx="458" cy="215" r="20" fill="#F59E0B"/>
      <circle cx="495" cy="265" r="34" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="3"/>
      <circle cx="497" cy="265" r="15" fill="#F59E0B"/>
      <circle cx="395" cy="275" r="14" fill="#EF4444"/>
    `, 'Kiaušiniai ir skrebučiai'),

    yogurt: () => makeFoodSvg('#FCE7F3', '#FBCFE8', `
      <ellipse cx="400" cy="235" rx="165" ry="110" fill="#FFFFFF"/>
      <ellipse cx="400" cy="230" rx="138" ry="86" fill="#FFFBEB"/>
      <circle cx="350" cy="215" r="16" fill="#E11D48"/>
      <circle cx="385" cy="200" r="14" fill="#4F46E5"/>
      <circle cx="425" cy="208" r="16" fill="#E11D48"/>
      <circle cx="455" cy="230" r="13" fill="#4F46E5"/>
      <circle cx="365" cy="252" r="13" fill="#4F46E5"/>
      <circle cx="410" cy="258" r="15" fill="#E11D48"/>
      <path d="M320 235 Q400 205 480 235" stroke="#F59E0B" stroke-width="6" fill="none" stroke-linecap="round"/>
    `, 'Jogurtas / Varškė'),

    salmon: () => makeFoodSvg('#E0F2FE', '#BAE6FD', `
      <ellipse cx="400" cy="235" rx="180" ry="115" fill="#FFFFFF"/>
      <rect x="295" y="175" width="170" height="72" rx="22" fill="#FB7185" transform="rotate(-6 380 211)"/>
      <path d="M315 182 L335 242 M355 178 L375 238 M395 175 L415 235 M435 172 L455 232" stroke="#FFE4E6" stroke-width="4" opacity="0.8"/>
      <circle cx="485" cy="215" r="24" fill="#FDE047" stroke="#EAB308" stroke-width="4"/>
      <ellipse cx="355" cy="275" rx="34" ry="20" fill="#FBBF24"/>
      <ellipse cx="425" cy="280" rx="30" ry="18" fill="#F59E0B"/>
      <circle cx="480" cy="268" r="22" fill="#16A34A"/>
    `, 'Žuvies patiekalas'),

    chicken: () => makeFoodSvg('#FEF3C7', '#FED7AA', `
      <ellipse cx="400" cy="235" rx="180" ry="115" fill="#FFFFFF"/>
      <ellipse cx="345" cy="215" rx="78" ry="44" fill="#D97706" transform="rotate(-10 345 215)"/>
      <path d="M300 205 L385 190 M308 225 L392 210" stroke="#92400E" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="465" cy="205" rx="52" ry="38" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="2"/>
      <circle cx="445" cy="268" r="26" fill="#15803D"/>
      <circle cx="478" cy="260" r="22" fill="#16A34A"/>
      <circle cx="418" cy="278" r="20" fill="#22C55E"/>
    `, 'Vištiena / Kalakutiena'),

    pasta: () => makeFoodSvg('#FEE2E2', '#FECACA', `
      <ellipse cx="400" cy="235" rx="175" ry="115" fill="#FFFFFF"/>
      <ellipse cx="400" cy="232" rx="135" ry="82" fill="#FDE047"/>
      <path d="M290 220 Q350 180 410 220 T510 220 M295 245 Q355 205 415 245 T505 245" stroke="#EAB308" stroke-width="8" fill="none" stroke-linecap="round"/>
      <ellipse cx="400" cy="230" rx="85" ry="48" fill="#DC2626"/>
      <circle cx="375" cy="222" r="12" fill="#7F1D1D"/>
      <circle cx="425" cy="236" r="12" fill="#7F1D1D"/>
      <ellipse cx="400" cy="212" rx="14" ry="8" fill="#16A34A" transform="rotate(-25 400 212)"/>
    `, 'Makaronai'),

    wrap: () => makeFoodSvg('#ECFCCB', '#D9F99D', `
      <ellipse cx="400" cy="235" rx="175" ry="115" fill="#FFFFFF"/>
      <rect x="285" y="185" width="230" height="92" rx="44" fill="#FDE68A" stroke="#D97706" stroke-width="4" transform="rotate(-8 400 231)"/>
      <circle cx="315" cy="238" r="26" fill="#16A34A"/>
      <circle cx="335" cy="225" r="18" fill="#EF4444"/>
      <circle cx="350" cy="245" r="16" fill="#D97706"/>
    `, 'Tortilija / Sumuštinis'),

    salad: () => makeFoodSvg('#DCFCE7', '#BBF7D0', `
      <ellipse cx="400" cy="235" rx="175" ry="115" fill="#FFFFFF"/>
      <circle cx="350" cy="220" r="45" fill="#22C55E"/>
      <circle cx="435" cy="215" r="48" fill="#16A34A"/>
      <circle cx="395" cy="255" r="46" fill="#4ADE80"/>
      <circle cx="360" cy="210" r="16" fill="#EF4444"/>
      <circle cx="445" cy="235" r="16" fill="#EF4444"/>
      <circle cx="405" cy="200" r="15" fill="#FACC15"/>
      <rect x="385" y="232" width="24" height="24" rx="4" fill="#F8FAFC"/>
      <rect x="425" y="195" width="22" height="22" rx="4" fill="#F8FAFC"/>
    `, 'Šviežios salotos'),

    meat: () => makeFoodSvg('#FDE68A', '#FCA5A5', `
      <ellipse cx="400" cy="235" rx="180" ry="115" fill="#FFFFFF"/>
      <ellipse cx="360" cy="220" rx="85" ry="52" fill="#991B1B" transform="rotate(-8 360 220)"/>
      <path d="M310 212 L405 198 M315 232 L410 218" stroke="#450A0A" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="470" cy="235" rx="44" ry="28" fill="#F59E0B"/>
      <circle cx="455" cy="272" r="20" fill="#16A34A"/>
    `, 'Mėsos patiekalas'),

    soup: () => makeFoodSvg('#FFEDD5', '#FDBA74', `
      <ellipse cx="400" cy="240" rx="165" ry="108" fill="#FFFFFF"/>
      <ellipse cx="400" cy="236" rx="135" ry="84" fill="#EA580C"/>
      <ellipse cx="400" cy="236" rx="95" ry="55" fill="#F97316" opacity="0.7"/>
      <circle cx="375" cy="225" r="12" fill="#FEF08A"/>
      <circle cx="425" cy="245" r="10" fill="#16A34A"/>
      <circle cx="405" cy="215" r="9" fill="#FFFFFF"/>
    `, 'Sriuba / Troškinys'),

    bowl: () => makeFoodSvg('#E0E7FF', '#C7D2FE', `
      <ellipse cx="400" cy="235" rx="175" ry="115" fill="#FFFFFF"/>
      <ellipse cx="400" cy="232" rx="140" ry="86" fill="#F5F5F4"/>
      <ellipse cx="350" cy="225" rx="46" ry="34" fill="#B45309"/>
      <ellipse cx="445" cy="215" rx="44" ry="30" fill="#16A34A"/>
      <ellipse cx="430" cy="262" rx="48" ry="26" fill="#F59E0B"/>
      <circle cx="365" cy="268" r="16" fill="#EF4444"/>
    `, 'Subalansuotas dubuo')
  };

  function getRecipeImage(recipe) {
    const t = (recipe.title || '').toLowerCase();
    if (t.includes('aviž') || t.includes('koš') || t.includes('banan') || t.includes('blyn')) return FOOD_ART.oatmeal();
    if (t.includes('kiaušin') || t.includes('omlet') || t.includes('avokad') || t.includes('skrebu')) return FOOD_ART.eggs();
    if (t.includes('jogurt') || t.includes('varšk') || t.includes('uog') || t.includes('glotnut') || t.includes('kokteil')) return FOOD_ART.yogurt();
    if (t.includes('lašiš') || t.includes('žuvi') || t.includes('menk') || t.includes('tun')) return FOOD_ART.salmon();
    if (t.includes('makaron') || t.includes('bolon') || t.includes('pasta') || t.includes('spage')) return FOOD_ART.pasta();
    if (t.includes('tortil') || t.includes('kesadil') || t.includes('sumušt') || t.includes('wrap')) return FOOD_ART.wrap();
    if (t.includes('salot')) return FOOD_ART.salad();
    if (t.includes('sriub') || t.includes('troškin') || t.includes('karis')) return FOOD_ART.soup();
    if (t.includes('vištien') || t.includes('kalakut') || t.includes('gruzdintuv')) return FOOD_ART.chicken();
    if (t.includes('jautien') || t.includes('kiaulien') || t.includes('farš') || t.includes('kotlet')) return FOOD_ART.meat();
    if (recipe.mealType === 'Pusryčiai') return FOOD_ART.oatmeal();
    if (recipe.mealType === 'Užkandis') return FOOD_ART.yogurt();
    if (recipe.mealType === 'Vakarienė') return FOOD_ART.chicken();
    return FOOD_ART.bowl();
  }

  const FALLBACK_IMG = FOOD_ART.bowl();
  window.__MEAL_FALLBACK = FALLBACK_IMG;

  function fmtEur(val) {
    return val.toFixed(2).replace('.', ',') + ' €';
  }

  function getStoreById(id) {
    return DB.stores.find(s => s.id === id) || DB.stores[0];
  }

  function getEffectivePrice(priceObj, useLoyalty) {
    if (!priceObj) return { price: 0, isDiscount: false, percent: 0, regular: 0 };
    const canDiscount = priceObj.discount !== null && (!priceObj.loyalty || useLoyalty);
    const finalPrice = canDiscount ? priceObj.discount : priceObj.regular;
    const pct = canDiscount ? Math.round((1 - priceObj.discount / priceObj.regular) * 100) : 0;
    return {
      price: finalPrice,
      regular: priceObj.regular,
      isDiscount: canDiscount,
      percent: pct,
      loyalty: priceObj.loyalty,
      until: priceObj.until
    };
  }

  function getBestPriceForProduct(productId, allowedStores) {
    const prod = DB.products[productId];
    if (!prod) return { price: 0, storeId: 'maxima', isDiscount: false, percent: 0 };
    const storesToCheck = (allowedStores && allowedStores.length) ? allowedStores : DB.stores.map(s => s.id);
    let best = null;
    for (const sid of storesToCheck) {
      const pObj = prod.prices[sid];
      if (!pObj) continue;
      const eff = getEffectivePrice(pObj, userData ? userData.profile.hasLoyalty : true);
      if (!best || eff.price < best.price) {
        best = { ...eff, storeId: sid };
      }
    }
    return best || { price: 0, storeId: storesToCheck[0], isDiscount: false, percent: 0 };
  }

  function getActiveSlots() {
    const slots = ['Pusryčiai', 'Pietūs', 'Vakarienė'];
    if (userData.profile.snacksPerDay >= 1) slots.push('Užkandis');
    return slots;
  }

  function ensureBiometrics(uData) {
    if (!uData || !uData.profile) return;
    const p = uData.profile;
    if (!p.gender) p.gender = 'male';
    if (!p.age) p.age = 20;
    if (!p.weight) p.weight = 80;
    if (!p.height) p.height = 185;
    if (!p.activity) p.activity = 'moderate';
  }

  function getActivityMultiplier(level) {
    const map = {
      sedentary: 1.2,
      light: 1.375,
      moderate: 1.55,
      active: 1.725,
      very_active: 1.9
    };
    return map[level] || 1.55;
  }

  function getActivityLabel(level) {
    const map = {
      sedentary: 'Sėdimas (be sporto)',
      light: 'Lengvas (1–3 trenir./sav.)',
      moderate: 'Vidutinis (3–5 trenir./sav.)',
      active: 'Aktyvus (6–7 trenir./sav.)',
      very_active: 'Labai aktyvus (fizinis darbas)'
    };
    return map[level] || 'Vidutinis (3–5 trenir./sav.)';
  }

  // Mifflin-St Jeor TDEE + Macro targets (with safe teen/underage adjustments)
  function calcDailyTargets(p) {
    const gender = p.gender || 'male';
    const age = Math.max(10, Math.min(100, Number(p.age || 20)));
    const weight = Math.max(25, Math.min(250, Number(p.weight || 80)));
    const height = Math.max(110, Math.min(230, Number(p.height || 185)));
    const isUnderage = age < 18;
    const bmr = gender === 'female'
      ? (10 * weight) + (6.25 * height) - (5 * age) - 161
      : (10 * weight) + (6.25 * height) - (5 * age) + 5;
    const tdee = bmr * getActivityMultiplier(p.activity);

    let targetKcal = tdee;
    let protPerKg = isUnderage ? 1.5 : 1.8;
    let fatPct = isUnderage ? 0.28 : 0.25;

    if (p.goal === 'Numesti svorio') {
      // Underage users get a gentle, growth-safe deficit instead of aggressive cutting
      targetKcal = isUnderage ? (tdee - 200) : (tdee - 450);
      protPerKg = isUnderage ? 1.6 : 2.0;
      fatPct = isUnderage ? 0.28 : 0.25;
    } else if (p.goal === 'Priaugti raumenų') {
      targetKcal = isUnderage ? (tdee + 250) : (tdee + 300);
      protPerKg = isUnderage ? 1.7 : 2.0;
      fatPct = isUnderage ? 0.27 : 0.25;
    } else {
      targetKcal = tdee;
      protPerKg = isUnderage ? 1.4 : 1.6;
      fatPct = 0.28;
    }

    const minFloor = isUnderage ? (gender === 'female' ? 1600 : 1800) : 1200;
    targetKcal = Math.max(minFloor, Math.round(targetKcal));
    const protein = Math.round(weight * protPerKg);
    const fat = Math.round((targetKcal * fatPct) / 9);
    const carbs = Math.max(80, Math.round((targetKcal - protein * 4 - fat * 9) / 4));
    return { bmr: Math.round(bmr), tdee: Math.round(tdee), kcal: targetKcal, protein, carbs, fat, isUnderage };
  }

  function calcPersonalizedPortions(recipe, profile, slot) {
    if (!recipe || !profile) return 1;
    const onePortion = calcRecipeMetricsByObj(recipe, 1);
    if (!onePortion || onePortion.kcal <= 0) return 1;
    const target = calcMealTargets(profile, slot);
    if (!target || target.kcal <= 0) return 1;
    const raw = target.kcal / onePortion.kcal;
    const rounded = Math.round(raw * 2) / 2; // nearest 0.5
    return Math.max(0.5, Math.min(3.0, rounded));
  }

  function calcMealTargets(p, slot) {
    const daily = calcDailyTargets(p);
    const hasSnack = Number(p.snacksPerDay || 0) >= 1;
    const shares = hasSnack
      ? { Pusryčiai: 0.25, Pietūs: 0.35, Vakarienė: 0.30, Užkandis: 0.10 }
      : { Pusryčiai: 0.28, Pietūs: 0.38, Vakarienė: 0.34, Užkandis: 0 };
    const share = shares[slot] || 0.25;
    return {
      kcal: Math.round(daily.kcal * share),
      protein: Math.round(daily.protein * share),
      carbs: Math.round(daily.carbs * share),
      fat: Math.round(daily.fat * share)
    };
  }

  // Build dynamic instructions with exact ingredient weights (grams)
  function buildStepsWithWeights(recipe, items) {
    const weightSummary = items.map(it => `${it.name} – ${it.grams} g`).join(', ');
    const enhanced = (recipe.steps || []).map(step => {
      let s = step;
      for (const it of items) {
        const lowerName = it.name.toLowerCase();
        const firstWord = lowerName.split(' ')[0];
        if (firstWord.length >= 4 && s.toLowerCase().includes(firstWord) && !s.includes(' g')) {
          const rx = new RegExp(`(${firstWord}\\w*)`, 'i');
          s = s.replace(rx, `$1 (${it.grams} g)`);
        }
      }
      return s;
    });
    return { weightSummary, steps: enhanced };
  }

  function calcRecipeMetricsByObj(recipe, portions = 1, customGrams = {}, swapped = {}) {
    let kcal = 0, protein = 0, carbs = 0, fat = 0, cost = 0, discountCount = 0;
    const items = [];
    const stores = userData ? userData.profile.stores : ['maxima', 'lidl'];

    for (const ing of recipe.ingredients) {
      const effectivePid = (swapped && swapped[ing.productId]) ? swapped[ing.productId] : ing.productId;
      const prod = DB.products[effectivePid];
      if (!prod) continue;
      const baseGrams = (customGrams && customGrams[ing.productId] !== undefined)
        ? customGrams[ing.productId]
        : ing.grams;
      const grams = Math.round(baseGrams * portions);
      if (grams <= 0) continue;

      const factor = grams / 100;
      kcal += prod.kcal * factor;
      protein += prod.protein * factor;
      carbs += prod.carbs * factor;
      fat += prod.fat * factor;

      const best = getBestPriceForProduct(effectivePid, stores);
      const itemCost = (grams / 1000) * best.price;
      cost += itemCost;
      if (best.isDiscount) discountCount++;

      items.push({
        origProductId: ing.productId,
        productId: effectivePid,
        name: prod.name,
        baseGrams,
        grams,
        cost: itemCost,
        best
      });
    }

    return {
      recipe,
      portions,
      kcal: Math.round(kcal),
      protein: Math.round(protein),
      carbs: Math.round(carbs),
      fat: Math.round(fat),
      cost,
      discountCount,
      items
    };
  }

  function calcPlanSlotMetrics(dayIdx, slot) {
    const entry = userData.weekPlan[dayIdx][slot];
    const recipe = DB.recipes.find(r => r.id === entry.recipeId) || DB.recipes[0];
    return calcRecipeMetricsByObj(recipe, entry.portions, entry.customGrams, entry.swapped);
  }

  // ---------- AUTH SCREEN ----------
  function renderAuthScreen() {
    const existingUsers = Object.entries(getAllUsers());
    const isReg = ui.authMode === 'register';
    const isReset = ui.authMode === 'reset';

    return `
      <div class="p-6 min-h-screen flex flex-col justify-center">
        <div class="text-center mb-6">
          <div class="w-16 h-16 rounded-2xl bg-coral text-white flex items-center justify-center text-3xl mx-auto mb-3 shadow-md">🍽️</div>
          <h1 class="text-2xl font-extrabold">Mitybos Planas LT</h1>
          <p class="text-stone-500 text-sm mt-1">105 receptai • Lietuvos parduotuvių kainos • Išsaugomos dietos</p>
        </div>

        <div class="bg-white rounded-3xl p-5 shadow-sm border border-stone-100 mb-5">
          ${!isReset ? `
            <div class="grid grid-cols-2 gap-2 bg-stone-100 p-1 rounded-xl mb-4">
              <button data-action="set-auth-mode" data-val="login" class="py-2 rounded-lg text-xs font-bold transition ${!isReg ? 'bg-white text-ink shadow-sm' : 'text-stone-500'}">Prisijungti</button>
              <button data-action="set-auth-mode" data-val="register" class="py-2 rounded-lg text-xs font-bold transition ${isReg ? 'bg-white text-ink shadow-sm' : 'text-stone-500'}">Registruotis</button>
            </div>
          ` : `
            <div class="flex items-center justify-between mb-4">
              <h2 class="font-extrabold text-base">Slaptažodžio atkūrimas</h2>
              <button data-action="set-auth-mode" data-val="login" class="text-xs font-bold text-coral">← Atgal</button>
            </div>
          `}

          <form id="auth-form" class="space-y-3">
            ${isReg ? `
              <div>
                <label class="text-xs font-semibold text-stone-500 block mb-1">Tavo vardas</label>
                <input name="name" type="text" required placeholder="pvz. Vykintas" class="w-full p-3 rounded-xl bg-bg border border-stone-200 text-sm outline-none focus:border-coral" />
              </div>
            ` : ''}
            <div>
              <label class="text-xs font-semibold text-stone-500 block mb-1">El. paštas arba vartotojo vardas</label>
              <input name="email" type="text" required placeholder="pvz. vardas@email.lt" class="w-full p-3 rounded-xl bg-bg border border-stone-200 text-sm outline-none focus:border-coral" />
            </div>
            ${isReg ? `
              <div>
                <label class="text-xs font-semibold text-stone-500 block mb-1">Atsarginis žodis (jei pamirši slaptažodį)</label>
                <input name="recovery" type="text" required placeholder="pvz. augintinio vardas arba miestas" class="w-full p-3 rounded-xl bg-bg border border-stone-200 text-sm outline-none focus:border-coral" />
              </div>
            ` : ''}
            ${isReset ? `
              <div>
                <label class="text-xs font-semibold text-stone-500 block mb-1">Atsarginis žodis (arba tavo vardas senesnei paskyrai)</label>
                <input name="recovery" type="text" required placeholder="Įvesk atsarginį žodį" class="w-full p-3 rounded-xl bg-bg border border-stone-200 text-sm outline-none focus:border-coral" />
              </div>
              <div>
                <label class="text-xs font-semibold text-stone-500 block mb-1">Naujas slaptažodis</label>
                <input name="password" type="password" required minlength="3" placeholder="••••••" class="w-full p-3 rounded-xl bg-bg border border-stone-200 text-sm outline-none focus:border-coral" />
              </div>
            ` : `
              <div>
                <label class="text-xs font-semibold text-stone-500 block mb-1">Slaptažodis</label>
                <input name="password" type="password" required minlength="3" placeholder="••••••" class="w-full p-3 rounded-xl bg-bg border border-stone-200 text-sm outline-none focus:border-coral" />
              </div>
            `}
            ${ui.authError ? `<div class="text-xs font-semibold text-red-600 bg-red-50 p-2.5 rounded-xl">${ui.authError}</div>` : ''}
            <button type="submit" class="w-full py-3.5 rounded-2xl bg-coral hover:bg-coralDark text-white font-bold text-sm shadow-sm transition">
              ${isReg ? 'Sukurti paskyrą ir pradėti →' : isReset ? 'Pakeisti slaptažodį →' : 'Prisijungti →'}
            </button>
          </form>

          ${!isReg && !isReset ? `
            <div class="text-center mt-3">
              <button data-action="set-auth-mode" data-val="reset" class="text-xs font-semibold text-stone-500 hover:text-coral transition">
                Pamiršai slaptažodį?
              </button>
            </div>
          ` : ''}
        </div>

        ${existingUsers.length ? `
          <div class="bg-white rounded-2xl p-4 border border-stone-100">
            <div class="text-xs font-bold uppercase tracking-wider text-stone-400 mb-2.5">Išsaugotos paskyros šiame įrenginyje</div>
            <div class="space-y-2">
              ${existingUsers.map(([email, u]) => `
                <button data-action="quick-login" data-email="${email}" class="w-full p-3 rounded-xl bg-bg hover:bg-orange-50/70 border border-stone-200/70 flex items-center justify-between text-left transition">
                  <div>
                    <div class="font-bold text-sm">${u.data.name}</div>
                    <div class="text-[11px] text-stone-500">${email} • ${u.data.profile.goal} (${u.data.profile.weeklyBudget} €)</div>
                  </div>
                  <span class="text-xs font-bold text-coral">Atidaryti →</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

    // ---------- ONBOARDING ----------
  function renderOnboarding() {
    const step = userData.onboardingStep;
    const totalSteps = 6;
    const pct = Math.round((step / totalSteps) * 100);
    const p = userData.profile;

    let body = '';
    if (step === 1) {
      const goals = [
        { id: 'Numesti svorio', desc: 'Subalansuotas kalorijų deficitas ir sotūs patiekalai', emoji: '🔥' },
        { id: 'Išlaikyti svorį', desc: 'Stabilus energijos lygis ir taupus meniu', emoji: '⚖️' },
        { id: 'Priaugti raumenų', desc: 'Daugiau baltymų ir kokybiškų angliavandenių', emoji: '💪' }
      ];
      const dailyPreview = calcDailyTargets(p);
      body = `
        <h1 class="text-2xl font-bold mb-1">Labas, ${userData.name}!</h1>
        <p class="text-stone-500 text-sm mb-4">Įvesk savo tikslą ir kūno duomenis — tiksliai apskaičiuosime dienos ir kiekvieno patiekalo normas.</p>
        <div class="space-y-2 mb-4">
          ${goals.map(g => `
            <button data-action="set-goal" data-val="${g.id}" class="w-full text-left p-3 rounded-2xl border-2 transition flex items-center gap-3 ${p.goal === g.id ? 'border-coral bg-orange-50/60' : 'border-stone-200 bg-white'}">
              <span class="text-xl">${g.emoji}</span>
              <div>
                <div class="font-semibold text-sm">${g.id}</div>
                <div class="text-[11px] text-stone-500">${g.desc}</div>
              </div>
            </button>
          `).join('')}
        </div>
        <div class="bg-white rounded-2xl p-4 border border-stone-200 space-y-3">
          <div class="grid grid-cols-2 gap-2">
            <button data-action="set-bio" data-field="gender" data-val="male" class="py-2 rounded-xl text-xs font-bold border ${p.gender === 'male' ? 'bg-coral text-white border-coral' : 'bg-bg text-stone-600 border-stone-200'}">Vyras</button>
            <button data-action="set-bio" data-field="gender" data-val="female" class="py-2 rounded-xl text-xs font-bold border ${p.gender === 'female' ? 'bg-coral text-white border-coral' : 'bg-bg text-stone-600 border-stone-200'}">Moteris</button>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="text-[10px] font-bold text-stone-500 block mb-1">Amžius</label>
              <input type="number" min="10" max="100" value="${p.age}" data-action="set-bio-input" data-field="age" class="w-full p-2 rounded-xl bg-bg border border-stone-200 text-xs font-bold" />
            </div>
            <div>
              <label class="text-[10px] font-bold text-stone-500 block mb-1">Svoris (kg)</label>
              <input type="number" min="30" max="250" value="${p.weight}" data-action="set-bio-input" data-field="weight" class="w-full p-2 rounded-xl bg-bg border border-stone-200 text-xs font-bold" />
            </div>
            <div>
              <label class="text-[10px] font-bold text-stone-500 block mb-1">Ūgis (cm)</label>
              <input type="number" min="120" max="230" value="${p.height}" data-action="set-bio-input" data-field="height" class="w-full p-2 rounded-xl bg-bg border border-stone-200 text-xs font-bold" />
            </div>
          </div>
          <div>
            <label class="text-[10px] font-bold text-stone-500 block mb-1">Aktyvumo lygis</label>
            <select data-action="set-bio-select" data-field="activity" class="w-full p-2 rounded-xl bg-bg border border-stone-200 text-xs font-semibold">
              ${['sedentary', 'light', 'moderate', 'active', 'very_active'].map(lvl => `
                <option value="${lvl}" ${p.activity === lvl ? 'selected' : ''}>${getActivityLabel(lvl)}</option>
              `).join('')}
            </select>
          </div>
          <div class="bg-orange-50/70 rounded-xl p-2.5 text-center text-xs">
            Tavo norma: <strong class="text-coral">${dailyPreview.kcal} kcal</strong> • B: <strong>${dailyPreview.protein}g</strong> • A: <strong>${dailyPreview.carbs}g</strong> • R: <strong>${dailyPreview.fat}g</strong>
            ${dailyPreview.isUnderage ? '<div class="text-[10px] text-emerald-700 font-semibold mt-1">✓ Pritaikyta nepilnamečiams (augimui saugus balansas)</div>' : ''}
          </div>
        </div>
      `;
    } else if (step === 2) {
      body = `
        <h1 class="text-2xl font-bold mb-2">Kur dažniausiai apsiperki?</h1>
        <p class="text-stone-500 text-sm mb-5">Sekame pasirinktų tinklų kainas ir savaitės akcijas.</p>
        <div class="grid grid-cols-2 gap-3 mb-5">
          ${DB.stores.map(s => {
            const active = p.stores.includes(s.id);
            return `
              <button data-action="toggle-store" data-val="${s.id}" class="p-4 rounded-2xl border-2 text-left transition ${active ? 'border-coral bg-white shadow-sm' : 'border-stone-200 bg-white/70 opacity-75'}">
                <div class="flex items-center justify-between mb-1">
                  <span class="font-bold text-base" style="color:${s.color}">${s.name}</span>
                  <span class="w-5 h-5 rounded-full flex items-center justify-center text-xs ${active ? 'bg-coral text-white' : 'bg-stone-200'}">${active ? '✓' : ''}</span>
                </div>
                <div class="text-xs text-stone-500">${s.loyalty}</div>
              </button>
            `;
          }).join('')}
        </div>
        <label class="flex items-center justify-between p-4 bg-white rounded-2xl border border-stone-200 cursor-pointer">
          <div>
            <div class="font-semibold text-sm">Turiu lojalumo korteles</div>
            <div class="text-xs text-stone-500">AČIŪ, Lidl Plus, IKI, Mano Rimi nuolaidos</div>
          </div>
          <input type="checkbox" data-action="toggle-loyalty" ${p.hasLoyalty ? 'checked' : ''} class="w-5 h-5 accent-coral" />
        </label>
      `;
    } else if (step === 3) {
      const tier = p.weeklyBudget <= 50 ? 'Taupus planas' : p.weeklyBudget <= 85 ? 'Standartinis planas' : 'Įvairus planas';
      const perMeal = (p.weeklyBudget / 21).toFixed(2).replace('.', ',');
      body = `
        <h1 class="text-2xl font-bold mb-2">Savaitės maisto biudžetas</h1>
        <p class="text-stone-500 text-sm mb-6">Parinksime receptus, kad tilptum į savo biudžetą.</p>
        <div class="bg-white rounded-2xl p-6 shadow-sm border border-stone-100 text-center mb-6">
          <div class="text-4xl font-extrabold text-coral mb-1">${p.weeklyBudget} € <span class="text-base font-normal text-stone-400">/ sav.</span></div>
          <div class="inline-block px-3 py-1 rounded-full bg-orange-50 text-coral text-xs font-semibold mb-4">${tier}</div>
          <input type="range" min="35" max="150" step="5" value="${p.weeklyBudget}" data-action="set-budget" class="w-full h-2 bg-stone-200 rounded-lg cursor-pointer" />
          <div class="flex justify-between text-xs text-stone-400 mt-2">
            <span>35 €</span><span>90 €</span><span>150 €</span>
          </div>
          <div class="mt-4 pt-4 border-t border-stone-100 text-xs text-stone-500">
            Vidutiniškai apie <strong class="text-ink">${perMeal} €</strong> vienam patiekalui
          </div>
        </div>
      `;
    } else if (step === 4) {
      const commonDislikes = [
        { id: 'salmon', label: '🐟 Lašiša' },
        { id: 'tuna', label: '🐟 Tunas' },
        { id: 'cod', label: '🐟 Menkė' },
        { id: 'cottage_cheese', label: '🧀 Varškė' },
        { id: 'pork_loin', label: '🥩 Kiauliena' },
        { id: 'mushrooms', label: '🍄 Pievagrybiai' },
        { id: 'broccoli', label: '🥦 Brokoliai' },
        { id: 'spinach', label: '🥬 Špinatai' },
        { id: 'beans', label: '🫘 Pupelės' },
        { id: 'tofu', label: '⬜ Tofu' },
        { id: 'nuts', label: '🥜 Riešutai' },
        { id: 'cheese', label: '🧀 Sūris' }
      ];
      body = `
        <h1 class="text-2xl font-bold mb-2">Kokių produktų nevalgai?</h1>
        <p class="text-stone-500 text-sm mb-5">Pažymėtų produktų neįtrauksime į tavo 7 dienų planą.</p>
        <div class="flex flex-wrap gap-2">
          ${commonDislikes.map(d => {
            const ex = p.excluded.includes(d.id);
            return `<button data-action="toggle-exclude" data-val="${d.id}" class="px-3.5 py-2.5 rounded-xl text-sm font-medium border transition ${ex ? 'bg-stone-800 text-white border-stone-800' : 'bg-white text-stone-700 border-stone-200'}">${d.label}</button>`;
          }).join('')}
        </div>
      `;
    } else if (step === 5) {
      const equipList = ['Viryklė', 'Orkaitė', 'Karšto oro gruzdintuvė', 'Trintuvas', 'Mikrobangų krosnelė'];
      body = `
        <h1 class="text-2xl font-bold mb-2">Virtuvės įranga ir užkandžiai</h1>
        <p class="text-stone-500 text-sm mb-5">Pažymėk, ką turi virtuvėje.</p>
        <div class="flex flex-wrap gap-2 mb-6">
          ${equipList.map(eq => {
            const active = p.equipment.includes(eq);
            return `<button data-action="toggle-equip" data-val="${eq}" class="px-4 py-2.5 rounded-xl text-sm font-medium border transition ${active ? 'bg-coral text-white border-coral' : 'bg-white text-stone-700 border-stone-200'}">${eq}</button>`;
          }).join('')}
        </div>
        <div class="font-semibold text-sm mb-3">Užkandžiai per dieną</div>
        <div class="grid grid-cols-2 gap-3">
          ${[0, 1].map(n => `
            <button data-action="set-snacks" data-val="${n}" class="p-3.5 rounded-2xl border-2 text-sm font-semibold ${p.snacksPerDay === n ? 'border-coral bg-orange-50/60 text-coral' : 'border-stone-200 bg-white'}">
              ${n === 0 ? 'Be užkandžių' : '1 užkandis'}
            </button>
          `).join('')}
        </div>
      `;
    } else if (step === 6) {
      const dt = calcDailyTargets(p);
      const targetKcal = dt.kcal;
      const targetProt = dt.protein;
      body = `
        <div class="text-center mb-6">
          <div class="w-16 h-16 rounded-full bg-orange-100 text-coral flex items-center justify-center text-3xl mx-auto mb-3">✨</div>
          <h1 class="text-2xl font-bold">Tavo 7 dienų planas paruoštas!</h1>
          <p class="text-stone-500 text-sm mt-1">Atrenkama iš 105 receptų bazės</p>
        </div>
        <div class="bg-white rounded-2xl p-5 shadow-sm border border-stone-100 space-y-3 text-sm">
          <div class="flex justify-between py-2 border-b border-stone-100"><span class="text-stone-500">Vartotojas</span><span class="font-semibold">${userData.name}</span></div>
          <div class="flex justify-between py-2 border-b border-stone-100"><span class="text-stone-500">Tikslas</span><span class="font-semibold">${p.goal}</span></div>
          <div class="flex justify-between py-2 border-b border-stone-100"><span class="text-stone-500">Dienos tikslas</span><span class="font-semibold">${targetKcal} kcal • ${targetProt}g baltymų</span></div>
          <div class="flex justify-between py-2 border-b border-stone-100"><span class="text-stone-500">Savaitės biudžetas</span><span class="font-semibold">${p.weeklyBudget} €</span></div>
          <div class="flex justify-between py-2 border-b border-stone-100"><span class="text-stone-500">Parduotuvės</span><span class="font-semibold">${p.stores.map(id => getStoreById(id).name).join(', ')}</span></div>
          <div class="flex justify-between py-2 text-emerald-700 font-semibold"><span>Sutaupoma su akcijomis</span><span>~15,80 € / sav.</span></div>
        </div>
      `;
    }

    return `
      <div class="p-5 min-h-screen flex flex-col justify-between">
        <div>
          <div class="flex items-center gap-3 mb-6">
            ${step > 1 ? `<button data-action="prev-step" class="w-9 h-9 rounded-full bg-white border border-stone-200 flex items-center justify-center text-sm font-bold">←</button>` : '<div class="w-9"></div>'}
            <div class="flex-1 h-2 bg-stone-200 rounded-full overflow-hidden">
              <div class="h-full bg-coral transition-all duration-300" style="width:${pct}%"></div>
            </div>
            <div class="text-xs font-semibold text-stone-400 w-9 text-right">${step}/${totalSteps}</div>
          </div>
          ${body}
        </div>
        <div class="pt-6">
          <button data-action="${step === totalSteps ? 'finish-onboarding' : 'next-step'}" class="w-full py-4 rounded-2xl bg-coral hover:bg-coralDark text-white font-bold text-base shadow-md transition">
            ${step === totalSteps ? 'Išsaugoti ir atidaryti planą →' : 'Tęsti'}
          </button>
        </div>
      </div>
    `;
  }

  // ---------- PLANAS TAB ----------
  function renderPlanTab() {
    const dayIdx = ui.activeDay;
    const slots = getActiveSlots();
    const famActive = Boolean(userData.family && userData.family.enabled);
    const myFamPortion = famActive ? getEffectiveMyFamilyPortion(dayIdx) : 1;
    const famMembers = famActive ? getFamilyMembersWithMe(userData, dayIdx) : [];
    const famCount = Math.max(1, famMembers.length);
    const metricsList = slots.map(slot => {
      const m = calcPlanSlotMetrics(dayIdx, slot);
      const isFamDinner = famActive && slot === 'Vakarienė' && m.portions > 0;
      const ratio = isFamDinner ? (myFamPortion / m.portions) : 1;
      const myCost = isFamDinner ? (m.cost / famCount) : m.cost;
      return {
        slot,
        ...m,
        isFamDinner,
        myCost,
        myKcal: Math.round(m.kcal * ratio),
        myProtein: Math.round(m.protein * ratio),
        myCarbs: Math.round(m.carbs * ratio),
        myFat: Math.round(m.fat * ratio)
      };
    });
    const totalKcal = metricsList.reduce((s, m) => s + m.myKcal, 0);
    const totalProt = metricsList.reduce((s, m) => s + m.myProtein, 0);
    const totalCost = metricsList.reduce((s, m) => s + m.myCost, 0);

    const eatenKcal = metricsList.reduce((s, m) => s + (userData.dayLogs[`${dayIdx}_${m.slot}`] === 'ate' ? m.myKcal : 0), 0);
    const eatenProt = metricsList.reduce((s, m) => s + (userData.dayLogs[`${dayIdx}_${m.slot}`] === 'ate' ? m.myProtein : 0), 0);
    const kcalPct = Math.min(100, Math.round((eatenKcal / (totalKcal || 1)) * 100));

    return `
      <div class="p-4">
        <div class="flex items-center justify-between mb-3">
          <div>
            <div class="text-xs font-semibold uppercase tracking-wider text-coral">Labas, ${userData.name}</div>
            <h1 class="text-2xl font-extrabold">Tavo planas</h1>
          </div>
          <div class="text-right">
            <div class="text-xs text-stone-500">Dienos kaina</div>
            <div class="text-lg font-extrabold text-emerald-700">${fmtEur(totalCost)}</div>
          </div>
        </div>

        <div class="grid grid-cols-7 gap-1.5 mb-4">
          ${DAYS.map((d, idx) => `
            <button data-action="set-day" data-val="${idx}" class="py-2 rounded-xl text-xs font-bold transition ${dayIdx === idx ? 'bg-coral text-white shadow-sm' : 'bg-white text-stone-500 border border-stone-100'}">
              ${d}
            </button>
          `).join('')}
        </div>

        ${(() => {
          const dt = calcDailyTargets(userData.profile);
          const pctTarget = Math.min(100, Math.round((eatenKcal / (dt.kcal || 1)) * 100));
          return `
            <div class="bg-white rounded-2xl p-4 shadow-sm border border-stone-100 mb-5">
              <div class="flex justify-between text-xs font-semibold mb-1.5">
                <span>Suvalgyta: ${eatenKcal} / <strong>${dt.kcal} kcal</strong> (norma)</span>
                <span class="text-coral">${eatenProt} / ${dt.protein}g B</span>
              </div>
              <div class="h-2.5 bg-stone-100 rounded-full overflow-hidden mb-2">
                <div class="h-full bg-coral rounded-full transition-all" style="width:${pctTarget}%"></div>
              </div>
              <div class="grid grid-cols-3 gap-1.5 text-center text-[10px] mb-2">
                <div class="bg-bg rounded-lg py-1">Baltymai: <strong>${dt.protein}g</strong></div>
                <div class="bg-bg rounded-lg py-1">Angliav.: <strong>${dt.carbs}g</strong></div>
                <div class="bg-bg rounded-lg py-1">Riebalai: <strong>${dt.fat}g</strong></div>
              </div>
              <div class="text-[11px] text-stone-400 flex justify-between">
                <span>Plane šiandien: ${totalKcal} kcal • B: ${totalProt}g</span>
                <span>${ui.liveSource === 'supabase' ? '🟢 Live DB' : `⚡ ${DB.recipes.length} receptai`}</span>
              </div>
            </div>
          `;
        })()}

        <div class="space-y-4">
          ${metricsList.map(m => {
            const log = userData.dayLogs[`${dayIdx}_${m.slot}`];
            const isFav = userData.favorites.includes(m.recipe.id);
            return `
              <div class="bg-white rounded-2xl overflow-hidden shadow-sm border ${log === 'ate' ? 'border-emerald-300' : 'border-stone-100'}">
                <div class="relative h-40 cursor-pointer" data-action="open-plan-recipe" data-slot="${m.slot}">
                  <img src="${m.recipe.image}" alt="${m.recipe.title}" class="w-full h-full object-cover" onerror="this.onerror=null;this.src=window.__MEAL_FALLBACK;" />
                  <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent"></div>
                  <div class="absolute top-3 left-3 flex gap-1.5">
                    <span class="px-2.5 py-1 rounded-full bg-white/95 text-ink text-xs font-bold">${m.slot}</span>
                    ${m.slot === 'Vakarienė' && userData.family && userData.family.enabled ? (() => {
                      const conflicts = getRecipeConflictsForFamily(m.recipe, userData);
                      return conflicts.length === 0
                        ? `<span class="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold">👨‍👩‍👧‍👦 Šeimai (${m.portions} porc.)</span>`
                        : `<span class="px-2.5 py-1 rounded-full bg-amber-500 text-white text-xs font-bold">⚠️ Netinka: ${conflicts.join(', ')}</span>`;
                    })() : ''}
                    ${m.discountCount > 0 ? `<span class="px-2.5 py-1 rounded-full bg-coral text-white text-xs font-bold">🔥 ${m.discountCount} su akcija</span>` : ''}
                  </div>
                  <div class="absolute top-3 right-3 flex items-center gap-1.5">
                    <span class="px-2.5 py-1 rounded-full bg-black/65 text-white text-xs font-semibold">~${fmtEur(m.cost)}</span>
                    <button data-action="toggle-fav" data-recipe="${m.recipe.id}" class="w-7 h-7 rounded-full bg-black/55 text-white flex items-center justify-center text-xs">${isFav ? '❤️' : '🤍'}</button>
                  </div>
                  <div class="absolute bottom-3 left-3 right-3 text-white">
                    <div class="font-bold text-base leading-snug">${m.recipe.title}</div>
                    <div class="text-xs text-white/85 mt-0.5">⏱ ${m.recipe.prepTime} min. • ${m.isFamDinner ? `Tau (${myFamPortion}x): ${m.myKcal} kcal • B: ${m.myProtein}g • A: ${m.myCarbs}g • R: ${m.myFat}g` : `${m.kcal} kcal • B: ${m.protein}g • A: ${m.carbs}g • R: ${m.fat}g`}</div>
                  </div>
                </div>
                <div class="p-3 space-y-2">
                  <div class="grid grid-cols-3 gap-2">
                    <button data-action="log-meal" data-slot="${m.slot}" data-status="ate" class="py-2 rounded-xl text-xs font-bold transition ${log === 'ate' ? 'bg-emerald-600 text-white' : 'bg-coral text-white'}">
                      ${log === 'ate' ? '✓ Suvalgyta' : 'Suvalgiau'}
                    </button>
                    <button data-action="log-meal" data-slot="${m.slot}" data-status="skipped" class="py-2 rounded-xl text-xs font-bold transition ${log === 'skipped' ? 'bg-stone-800 text-white' : 'bg-stone-100 text-stone-700'}">
                      Praleidau
                    </button>
                    <button data-action="open-swap" data-slot="${m.slot}" class="py-2 rounded-xl text-xs font-bold border border-stone-200 text-stone-700 bg-white">
                      Keisti
                    </button>
                  </div>
                  ${m.slot === 'Vakarienė' && famActive ? `
                    <button data-action="toggle-my-dinner-skip" class="w-full py-1.5 rounded-xl text-[11px] font-bold transition ${isMyDinnerSkipped(dayIdx) ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-stone-50 text-stone-500 border border-stone-200/70'}">
                      ${isMyDinnerSkipped(dayIdx) ? '🍽️ Pažymėta: šią vakarienę nevalgysiu (paspausk, kad grąžintum)' : '🚫 Šiandien nevalgysiu vakarienės (mažinti mano porciją)'}
                    </button>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // ---------- RECEPTAI TAB (Browse all 105 recipes) ----------
  function renderRecipesTab() {
    const q = ui.recipeSearch.toLowerCase();
    const filters = ['Visi', 'Mėgstamiausi', 'Pusryčiai', 'Pietūs', 'Vakarienė', 'Užkandis', 'Daug baltymų', 'Taupu', 'Greita', 'Karšto oro gruzdintuvė', 'Vegetariška', 'Veganiška'];

    const list = DB.recipes.filter(r => {
      if (q && !r.title.toLowerCase().includes(q)) return false;
      if (ui.recipeFilter === 'Mėgstamiausi') return userData.favorites.includes(r.id);
      if (['Pusryčiai', 'Pietūs', 'Vakarienė', 'Užkandis'].includes(ui.recipeFilter)) return r.mealType === ui.recipeFilter;
      if (ui.recipeFilter !== 'Visi') return r.tags.includes(ui.recipeFilter);
      return true;
    });

    return `
      <div class="p-4">
        <div class="flex items-center justify-between mb-3">
          <div>
            <h1 class="text-2xl font-extrabold">Receptų knyga</h1>
            <p class="text-xs text-stone-500">Rodoma ${list.length} iš ${DB.recipes.length} receptų</p>
          </div>
        </div>

        <input type="text" placeholder="Ieškoti iš 105 receptų..." value="${ui.recipeSearch}" data-action="recipe-search" class="w-full p-3.5 rounded-2xl bg-white border border-stone-200 text-sm mb-3 outline-none focus:border-coral shadow-sm" />

        <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-3 mb-2">
          ${filters.map(f => `
            <button data-action="set-recipe-filter" data-val="${f}" class="px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${ui.recipeFilter === f ? 'bg-coral text-white' : 'bg-white border border-stone-200 text-stone-600'}">${f}</button>
          `).join('')}
        </div>

        <div class="grid grid-cols-2 gap-3">
          ${list.map(r => {
            const m = calcRecipeMetricsByObj(r, 1);
            const isFav = userData.favorites.includes(r.id);
            return `
              <div data-action="open-browse-recipe" data-recipe="${r.id}" class="bg-white rounded-2xl overflow-hidden border border-stone-100 shadow-sm cursor-pointer flex flex-col justify-between">
                <div>
                  <div class="relative h-28">
                    <img src="${r.image}" alt="${r.title}" class="w-full h-full object-cover" loading="lazy" onerror="this.onerror=null;this.src=window.__MEAL_FALLBACK;" />
                    <span class="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-white/90 text-[10px] font-bold">${r.mealType}</span>
                    <button data-action="toggle-fav" data-recipe="${r.id}" class="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/50 text-white text-[11px] flex items-center justify-center">${isFav ? '❤️' : '🤍'}</button>
                  </div>
                  <div class="p-2.5">
                    <div class="text-xs font-bold leading-snug line-clamp-2 mb-1">${r.title}</div>
                    <div class="text-[11px] text-stone-500">${m.kcal} kcal • B: ${m.protein}g</div>
                  </div>
                </div>
                <div class="px-2.5 pb-2.5 flex items-center justify-between text-[11px]">
                  <span class="text-stone-400">⏱ ${r.prepTime} min.</span>
                  <span class="font-bold text-emerald-700">${fmtEur(m.cost)}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // ---------- KREPŠELIS TAB ----------
  function renderCartTab() {
    const slots = getActiveSlots();
    const totals = {};
    for (let d = 0; d < 7; d++) {
      for (const slot of slots) {
        const m = calcPlanSlotMetrics(d, slot);
        for (const item of m.items) {
          totals[item.productId] = (totals[item.productId] || 0) + item.grams;
        }
      }
    }

    const userStores = userData.profile.stores.length ? userData.profile.stores : DB.stores.map(s => s.id);
    const storeTotals = userStores.map(sid => {
      let sum = 0;
      for (const [pid, g] of Object.entries(totals)) {
        const prod = DB.products[pid];
        if (!prod || !prod.prices[sid]) continue;
        const eff = getEffectivePrice(prod.prices[sid], userData.profile.hasLoyalty);
        sum += (g / 1000) * eff.price;
      }
      return { store: getStoreById(sid), total: sum };
    }).sort((a, b) => a.total - b.total);

    const cheapestStore = storeTotals[0];
    let splitTotal = 0;
    const grouped = {};

    for (const [pid, g] of Object.entries(totals)) {
      const prod = DB.products[pid];
      if (!prod) continue;
      const best = userData.shopMode === 'split'
        ? getBestPriceForProduct(pid, userStores)
        : { ...getEffectivePrice(prod.prices[cheapestStore.store.id], userData.profile.hasLoyalty), storeId: cheapestStore.store.id };
      const cost = (g / 1000) * best.price;
      splitTotal += cost;
      if (!grouped[prod.category]) grouped[prod.category] = [];
      grouped[prod.category].push({ pid, prod, grams: g, cost, best });
    }

    const famActiveCart = Boolean(userData.family && userData.family.enabled && userData.family.code);
    const famMembersCount = famActiveCart ? Math.max(1, (userData.family.members || []).length || 1) : 1;
    const effectiveBudget = userData.profile.weeklyBudget * famMembersCount;
    const cartTotal = userData.shopMode === 'split' ? splitTotal : cheapestStore.total;
    const budgetDiff = effectiveBudget - cartTotal;

    return `
      <div class="p-4">
        <div class="flex justify-between items-start mb-4">
          <div>
            <h1 class="text-2xl font-extrabold">Pirkinių krepšelis</h1>
            <p class="text-xs text-stone-500">Suskaičiuota visai 7 dienų savaitei${famActiveCart ? ` • Šeimos biudžetas: ${fmtEur(effectiveBudget)}` : ''}</p>
          </div>
          <button data-action="copy-cart-list" class="px-3 py-1.5 rounded-xl bg-white border border-stone-200 text-xs font-bold text-ink shadow-sm">📋 Kopijuoti</button>
          <span class="px-2.5 py-1 rounded-full text-xs font-bold ${budgetDiff >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}">
            ${budgetDiff >= 0 ? 'Telpa į biudžetą' : 'Viršija ' + fmtEur(Math.abs(budgetDiff))}
          </span>
        </div>

        <div class="bg-white rounded-2xl p-4 shadow-sm border border-stone-100 mb-4">
          <div class="text-xs font-semibold text-stone-500 mb-2">Savaitės krepšelio palyginimas</div>
          <div class="space-y-2 mb-3">
            ${storeTotals.map((st, idx) => `
              <div class="flex items-center justify-between text-sm ${idx === 0 ? 'font-bold text-emerald-700' : 'text-stone-600'}">
                <span class="flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full" style="background:${st.store.color}"></span>
                  ${st.store.name} ${idx === 0 ? '<span class="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">Pigiausia</span>' : ''}
                </span>
                <span>${fmtEur(st.total)}</span>
              </div>
            `).join('')}
          </div>
          <div class="grid grid-cols-2 gap-2 pt-3 border-t border-stone-100">
            <button data-action="set-shop-mode" data-val="single" class="py-2 rounded-xl text-xs font-bold ${userData.shopMode === 'single' ? 'bg-coral text-white' : 'bg-stone-100 text-stone-600'}">
              1 parduotuvė (${fmtEur(cheapestStore.total)})
            </button>
            <button data-action="set-shop-mode" data-val="split" class="py-2 rounded-xl text-xs font-bold ${userData.shopMode === 'split' ? 'bg-coral text-white' : 'bg-stone-100 text-stone-600'}">
              Maks. taupymas (${fmtEur(splitTotal)})
            </button>
          </div>
        </div>

        <div class="space-y-4">
          ${Object.entries(grouped).map(([cat, items]) => `
            <div class="bg-white rounded-2xl p-4 shadow-sm border border-stone-100">
              <div class="text-xs font-bold uppercase tracking-wider text-stone-400 mb-3">${cat}</div>
              <div class="space-y-2.5">
                ${items.map(it => {
                  const checked = !!userData.checkedItems[it.pid];
                  const st = getStoreById(it.best.storeId);
                  const qtyLabel = it.grams >= 1000 ? (it.grams / 1000).toFixed(2).replace('.', ',') + ' ' + it.prod.unit : it.grams + ' g';
                  return `
                    <label class="flex items-center justify-between gap-3 cursor-pointer ${checked ? 'opacity-45 line-through' : ''}">
                      <div class="flex items-center gap-3">
                        <input type="checkbox" data-action="toggle-cart-item" data-val="${it.pid}" ${checked ? 'checked' : ''} class="w-4 h-4 accent-coral rounded" />
                        <div>
                          <div class="text-sm font-semibold">${it.prod.name}</div>
                          <div class="text-xs text-stone-500">${qtyLabel} • <span style="color:${st.color}" class="font-semibold">${st.name}</span> ${it.best.isDiscount ? `<span class="text-coral font-bold">(-${it.best.percent}%)</span>` : ''}</div>
                        </div>
                      </div>
                      <div class="text-sm font-bold whitespace-nowrap">${fmtEur(it.cost)}</div>
                    </label>
                  `;
                }).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // ---------- AKCIJOS TAB ----------
  function renderDiscountsTab() {
    const deals = [];
    for (const prod of Object.values(DB.products)) {
      for (const [sid, pObj] of Object.entries(prod.prices)) {
        if (pObj.discount !== null) {
          if (ui.discountStoreFilter !== 'all' && ui.discountStoreFilter !== sid) continue;
          const pct = Math.round((1 - pObj.discount / pObj.regular) * 100);
          const matchingRecipes = DB.recipes.filter(r => r.ingredients.some(i => i.productId === prod.id)).length;
          deals.push({ prod, store: getStoreById(sid), pObj, pct, matchingRecipes });
        }
      }
    }
    deals.sort((a, b) => b.pct - a.pct);

    return `
      <div class="p-4">
        <h1 class="text-2xl font-extrabold mb-1">Savaitės akcijos</h1>
        <p class="text-xs text-stone-500 mb-4">Geriausios nuolaidos 55 pagrindiniams produktams</p>

        <div class="flex gap-2 overflow-x-auto no-scrollbar pb-3 mb-2">
          <button data-action="filter-discount-store" data-val="all" class="px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${ui.discountStoreFilter === 'all' ? 'bg-ink text-white' : 'bg-white border border-stone-200 text-stone-600'}">Visos</button>
          ${DB.stores.map(s => `
            <button data-action="filter-discount-store" data-val="${s.id}" class="px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${ui.discountStoreFilter === s.id ? 'bg-coral text-white' : 'bg-white border border-stone-200 text-stone-600'}">${s.name}</button>
          `).join('')}
        </div>

        <div class="space-y-3">
          ${deals.map(d => `
            <div class="bg-white rounded-2xl p-4 shadow-sm border border-stone-100">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2 mb-1">
                    <span class="px-2 py-0.5 rounded-md text-[11px] font-bold" style="background:${d.store.bg}; color:${d.store.color}">${d.store.name}</span>
                    <span class="px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-bold">-${d.pct}%</span>
                    ${d.pObj.loyalty ? `<span class="text-[10px] text-stone-500 font-medium">Su ${d.store.loyalty}</span>` : ''}
                  </div>
                  <div class="font-bold text-sm">${d.prod.name}</div>
                  <div class="text-[11px] text-stone-400">Galioja iki ${d.pObj.until || 'savaitės pab.'} • 1 ${d.prod.unit}</div>
                </div>
                <div class="text-right">
                  <div class="text-xs text-stone-400 line-through">${fmtEur(d.pObj.regular)}</div>
                  <div class="text-lg font-extrabold text-coral">${fmtEur(d.pObj.discount)}</div>
                </div>
              </div>
              ${d.matchingRecipes > 0 ? `
                <button data-action="open-deal-recipes" data-product="${d.prod.id}" class="mt-3 w-full py-2 rounded-xl bg-orange-50 text-coral text-xs font-bold">
                  Rodyti receptus su šiuo produktu (${d.matchingRecipes})
                </button>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // ---------- PROFILIS & SAVED DIETS HISTORY TAB ----------
  function renderProfileTab() {
    const p = userData.profile;
    return `
      <div class="p-4">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h1 class="text-2xl font-extrabold">${userData.name}</h1>
            <p class="text-xs text-stone-500">${ui.activeUserEmail}</p>
          </div>
          <button data-action="logout" class="px-3.5 py-2 rounded-xl bg-stone-200/80 text-stone-700 text-xs font-bold">Atsijungti</button>
        </div>

        <div class="bg-white rounded-2xl p-4 shadow-sm border border-stone-100 space-y-2.5 text-sm mb-4">
          <div class="text-xs font-bold uppercase tracking-wider text-stone-400 mb-1">Dabartinė išsaugota dieta</div>
          ${(() => {
            const dt = calcDailyTargets(p);
            return `
              <div class="flex justify-between py-1 border-b border-stone-100"><span class="text-stone-500">Tikslas</span><span class="font-bold">${p.goal}</span></div>
              <div class="flex justify-between py-1 border-b border-stone-100"><span class="text-stone-500">Duomenys</span><span class="font-bold">${p.gender === 'female' ? 'Moteris' : 'Vyras'}, ${p.age} m., ${p.weight} kg, ${p.height} cm</span></div>
              <div class="flex justify-between py-1 border-b border-stone-100"><span class="text-stone-500">Dienos norma</span><span class="font-bold text-coral">${dt.kcal} kcal (B:${dt.protein} A:${dt.carbs} R:${dt.fat})</span></div>
            `;
          })()}
          <div class="flex justify-between py-1 border-b border-stone-100"><span class="text-stone-500">Savaitės biudžetas</span><span class="font-bold">${p.weeklyBudget} €</span></div>
          <div class="flex justify-between py-1 border-b border-stone-100"><span class="text-stone-500">Parduotuvės</span><span class="font-bold">${p.stores.map(id => getStoreById(id).name).join(', ')}</span></div>
          <div class="flex justify-between py-1 border-b border-stone-100"><span class="text-stone-500">Lojalumo kortelės</span><span class="font-bold">${p.hasLoyalty ? 'Taip' : 'Ne'}</span></div>
          <div class="flex justify-between py-1"><span class="text-stone-500">Nemėgstami</span><span class="font-bold text-right max-w-[60%]">${p.excluded.length ? p.excluded.map(id => DB.products[id]?.name || id).join(', ') : 'Nėra'}</span></div>
        </div>

        <div class="bg-white rounded-2xl p-4 shadow-sm border border-stone-100 mb-4 space-y-3">
          <div class="text-xs font-bold uppercase tracking-wider text-coral">⚖️ Tavo kūno duomenys ir porcijos</div>
          <div class="grid grid-cols-2 gap-2">
            <button data-action="set-bio" data-field="gender" data-val="male" class="py-2 rounded-xl text-xs font-bold border ${p.gender === 'male' ? 'bg-coral text-white border-coral' : 'bg-bg text-stone-600 border-stone-200'}">Vyras</button>
            <button data-action="set-bio" data-field="gender" data-val="female" class="py-2 rounded-xl text-xs font-bold border ${p.gender === 'female' ? 'bg-coral text-white border-coral' : 'bg-bg text-stone-600 border-stone-200'}">Moteris</button>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="text-[10px] font-bold text-stone-500 block mb-1">Amžius</label>
              <input type="number" min="10" max="100" value="${p.age}" data-action="set-bio-input" data-field="age" class="w-full p-2 rounded-xl bg-bg border border-stone-200 text-xs font-bold" />
            </div>
            <div>
              <label class="text-[10px] font-bold text-stone-500 block mb-1">Svoris (kg)</label>
              <input type="number" min="25" max="250" value="${p.weight}" data-action="set-bio-input" data-field="weight" class="w-full p-2 rounded-xl bg-bg border border-stone-200 text-xs font-bold" />
            </div>
            <div>
              <label class="text-[10px] font-bold text-stone-500 block mb-1">Ūgis (cm)</label>
              <input type="number" min="110" max="230" value="${p.height}" data-action="set-bio-input" data-field="height" class="w-full p-2 rounded-xl bg-bg border border-stone-200 text-xs font-bold" />
            </div>
          </div>
          <div>
            <label class="text-[10px] font-bold text-stone-500 block mb-1">Aktyvumo lygis</label>
            <select data-action="set-bio-select" data-field="activity" class="w-full p-2 rounded-xl bg-bg border border-stone-200 text-xs font-semibold">
              ${['sedentary', 'light', 'moderate', 'active', 'very_active'].map(lvl => `
                <option value="${lvl}" ${p.activity === lvl ? 'selected' : ''}>${getActivityLabel(lvl)}</option>
              `).join('')}
            </select>
          </div>
          ${calcDailyTargets(p).isUnderage ? `<div class="text-[11px] text-emerald-700 bg-emerald-50 p-2 rounded-xl font-semibold">✓ Nepilnamečiams (iki 18 m.) taikomas augimui saugus kalorijų balansas.</div>` : ''}
          <button data-action="personalize-all-portions" class="w-full py-2.5 rounded-xl bg-coral text-white text-xs font-bold shadow-sm">
            ⚖️ Pritaikyti visos savaitės porcijas pagal mano duomenis
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2.5 mb-5">
          <button data-action="save-diet-snapshot" class="py-3 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-sm">
            💾 Išsaugoti į istoriją
          </button>
          <button data-action="regenerate-week" class="py-3 rounded-2xl bg-coral text-white font-bold text-xs shadow-sm">
            🔄 Nauja 7 d. kombinacija
          </button>
          <button data-action="restart-onboarding" class="py-3 rounded-2xl bg-white border border-stone-200 font-bold text-xs text-ink">
            ✏️ Keisti anketą
          </button>
          <button data-action="reset-day" class="py-3 rounded-2xl bg-orange-50 text-coral font-bold text-xs">
            🧹 Išvalyti žymėjimus
          </button>
        </div>

        <div class="bg-white rounded-2xl p-4 shadow-sm border border-stone-100 mb-5">
          <div class="flex items-center justify-between mb-2">
            <div>
              <div class="text-xs font-bold uppercase tracking-wider text-coral">👨‍👩‍👧‍👦 Bendra šeimos vakarienė</div>
              <div class="text-[11px] text-stone-500">Sujunkite paskyras per kodą — 1 vakarienė visiems</div>
            </div>
          </div>

          ${userData.family.code ? (() => {
            const famEx = getFamilyExcluded(userData);
            const matchingDinners = DB.recipes.filter(r => r.mealType === 'Vakarienė' && !r.ingredients.some(i => famEx.includes(i.productId))).length;
            const totalPortions = getFamilyDinnerPortions(userData);
            const myEmail = (ui.activeUserEmail || '').toLowerCase();
            const otherMembers = (userData.family.members || []).filter(m => !m.email || m.email.toLowerCase() !== myEmail);
            return `
              <div class="mt-3 pt-3 border-t border-stone-100">
                <div class="flex items-center justify-between bg-bg p-3 rounded-xl border border-stone-200/80 mb-3">
                  <div>
                    <div class="font-extrabold text-sm">${userData.family.name || 'Mūsų šeima'}</div>
                    <div class="text-xs text-stone-500">Kvietimo kodas: <span class="font-mono font-extrabold text-coral select-all">${userData.family.code}</span></div>
                  </div>
                  <div class="flex gap-1.5">
                    <button data-action="sync-family-now" class="px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs font-bold">🔄</button>
                    <button data-action="leave-family" class="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 text-[11px] font-bold">Palikti</button>
                  </div>
                </div>

                <div class="flex items-center justify-between text-xs bg-orange-50/70 text-ink p-2.5 rounded-xl mb-3">
                  <span>Visai šeimai tinka: <strong class="text-coral">${matchingDinners}</strong> vakarienės</span>
                  <span>Porcijos: <strong>${totalPortions}</strong></span>
                </div>

                <div class="p-3 rounded-xl bg-bg border border-coral/30 mb-3">
                  <div class="flex items-center justify-between mb-2">
                    <div class="font-bold text-sm">${userData.name} <span class="text-[10px] text-coral font-semibold">(Tu)</span></div>
                    <div class="flex items-center gap-1">
                      ${[0.5, 1, 1.5].map(sz => `
                        <button data-action="set-my-family-portion" data-val="${sz}" class="px-2 py-0.5 rounded-md text-[10px] font-bold ${Number(userData.family.myPortionSize || 1) === sz ? 'bg-coral text-white' : 'bg-white border border-stone-200 text-stone-500'}">${sz}x</button>
                      `).join('')}
                    </div>
                  </div>
                  <div class="text-[10px] text-stone-400 mb-1.5">Ko tu nevalgai (sinchronizuojama su šeima):</div>
                  <div class="flex flex-wrap gap-1.5">
                    ${FAMILY_DISLIKES_OPTIONS.map(opt => {
                      const ex = (userData.profile.excluded || []).includes(opt.id);
                      return `<button data-action="toggle-exclude" data-val="${opt.id}" class="px-2 py-1 rounded-lg text-[11px] font-medium border transition ${ex ? 'bg-stone-800 text-white border-stone-800' : 'bg-white text-stone-600 border-stone-200'}">${opt.label}</button>`;
                    }).join('')}
                  </div>
                </div>

                ${otherMembers.length ? `
                  <div class="space-y-2 mb-3">
                    ${otherMembers.map(m => `
                      <div class="p-3 rounded-xl bg-bg border border-stone-200/80">
                        <div class="flex items-center justify-between mb-1">
                          <div class="font-bold text-sm">${m.name}</div>
                          <span class="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10px] font-bold text-stone-600">${m.portionSize || 1}x porc.</span>
                        </div>
                        <div class="text-[11px] text-stone-500">
                          Nevalgo: <strong class="text-ink">${(m.excluded && m.excluded.length) ? m.excluded.map(id => DB.products[id]?.name || id).join(', ') : 'Valgo viską'}</strong>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : `
                  <p class="text-xs text-stone-400 mb-3">Pasidalink kodu <strong class="text-ink">${userData.family.code}</strong> su šeimos nariais — kai jie prisijungs savo telefonuose, jų vardai ir pasirinkimai atsiras čia.</p>
                `}

                <button data-action="apply-family-dinners" class="w-full py-2.5 rounded-xl bg-coral text-white text-xs font-bold shadow-sm">
                  ✨ Pritaikyti visas 7 vakarienes šeimai (${totalPortions} porc.)
                </button>
              </div>
            `;
          })() : `
            <div class="mt-3 pt-3 border-t border-stone-100 space-y-3">
              <form id="create-family-form" class="flex gap-2">
                <input name="familyName" type="text" required placeholder="Šeimos pavadinimas (pvz. Mūsų šeima)" class="flex-1 p-2.5 rounded-xl bg-bg border border-stone-200 text-xs outline-none focus:border-coral" />
                <button type="submit" class="px-3.5 py-2.5 rounded-xl bg-coral text-white text-xs font-bold whitespace-nowrap">Sukurti</button>
              </form>
              <div class="text-center text-[11px] text-stone-400">arba prisijunk prie jau sukurtos šeimos</div>
              <form id="join-family-form" class="flex gap-2">
                <input name="familyCode" type="text" required placeholder="Įvesk kodą (pvz. SEIMA-4821)" class="flex-1 p-2.5 rounded-xl bg-bg border border-stone-200 text-xs uppercase outline-none focus:border-coral" />
                <button type="submit" class="px-3.5 py-2.5 rounded-xl bg-ink text-white text-xs font-bold whitespace-nowrap">Prisijungti</button>
              </form>
            </div>
          `}
        </div>

        <div class="bg-white rounded-2xl p-4 shadow-sm border border-stone-100">
          <div class="text-xs font-bold uppercase tracking-wider text-stone-400 mb-3">Ankstesni pasirinkimai ir išsaugotos dietos (${userData.savedDiets.length})</div>
          ${userData.savedDiets.length === 0 ? `
            <p class="text-xs text-stone-400">Dar neturi išsaugotų ankstesnių planų. Paspausk „Išsaugoti į istoriją“, kad galėtum bet kada prie jų sugrįžti.</p>
          ` : `
            <div class="space-y-2.5">
              ${userData.savedDiets.map(snap => `
                <div class="p-3 rounded-xl bg-bg border border-stone-200/70 flex items-center justify-between gap-2">
                  <div>
                    <div class="text-xs font-bold">${snap.label}</div>
                    <div class="text-[11px] text-stone-500">${snap.date} • ${snap.profile.stores.map(id => getStoreById(id).name).join(', ')}</div>
                  </div>
                  <div class="flex gap-1.5">
                    <button data-action="restore-snapshot" data-id="${snap.id}" class="px-2.5 py-1.5 rounded-lg bg-coral text-white text-[11px] font-bold">Atkurti</button>
                    <button data-action="delete-snapshot" data-id="${snap.id}" class="px-2 py-1.5 rounded-lg bg-stone-200 text-stone-600 text-[11px] font-bold">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    `;
  }

  // ---------- MODALS ----------
  function renderRecipeModal() {
    if (!ui.activeRecipeModal) return '';
    const isPlan = ui.activeRecipeModal.mode === 'plan';
    const slot = ui.activeRecipeModal.slot;
    const m = isPlan
      ? calcPlanSlotMetrics(ui.activeDay, slot)
      : calcRecipeMetricsByObj(DB.recipes.find(r => r.id === ui.activeRecipeModal.recipeId), 1);

    return `
      <div class="fixed inset-0 z-50 bg-black/50 flex items-end justify-center">
        <div class="w-full max-w-[480px] bg-bg rounded-t-3xl max-h-[90vh] overflow-y-auto p-5">
          <div class="flex justify-between items-center mb-3">
            <span class="text-xs font-bold uppercase text-coral">${isPlan ? `${DAYS[ui.activeDay]} • ${slot}` : m.recipe.mealType}</span>
            <button data-action="close-modals" class="w-8 h-8 rounded-full bg-white border border-stone-200 font-bold">✕</button>
          </div>
          <img src="${m.recipe.image}" class="w-full h-44 object-cover rounded-2xl mb-4" onerror="this.onerror=null;this.src=window.__MEAL_FALLBACK;" />
          <h2 class="text-xl font-extrabold mb-3">${m.recipe.title}</h2>

          ${isPlan ? `
            <div class="flex items-center justify-between bg-white p-3.5 rounded-2xl border border-stone-100 mb-4">
              <span class="text-sm font-semibold">Porcijų skaičius</span>
              <div class="flex items-center gap-3">
                <button data-action="change-portions" data-slot="${slot}" data-delta="-0.5" class="w-8 h-8 rounded-full bg-stone-100 font-bold">-</button>
                <span class="font-extrabold w-8 text-center">${m.portions}</span>
                <button data-action="change-portions" data-slot="${slot}" data-delta="0.5" class="w-8 h-8 rounded-full bg-coral text-white font-bold">+</button>
              </div>
            </div>
          ` : `
            <button data-action="apply-deal-recipe" data-recipe="${m.recipe.id}" data-mealtype="${m.recipe.mealType}" class="w-full py-3 rounded-2xl bg-coral text-white font-bold text-sm mb-4 shadow-sm">
              + Pridėti į ${DAYS[ui.activeDay]} (${m.recipe.mealType}) planą
            </button>
          `}

          ${isPlan && slot === 'Vakarienė' && userData.family && userData.family.enabled ? (() => {
            const members = getFamilyMembersWithMe(userData, ui.activeDay);
            const entry = userData.weekPlan[ui.activeDay][slot];
            const onePortion = calcRecipeMetricsByObj(m.recipe, 1, entry.customGrams, entry.swapped);
            return `
              <div class="bg-white rounded-2xl p-3.5 border border-stone-100 mb-4">
                <div class="flex items-center justify-between mb-2.5">
                  <div class="text-xs font-bold uppercase tracking-wider text-coral">👨‍👩‍👧‍👦 Kiekvienam šeimos nariui</div>
                  <div class="text-[11px] text-stone-400">Iš viso: ${m.portions} porc.</div>
                </div>
                <div class="space-y-2">
                  ${members.map(mem => {
                    const sz = mem.portionSize;
                    const mkcal = Math.round(onePortion.kcal * sz);
                    const mprot = Math.round(onePortion.protein * sz);
                    const mcarb = Math.round(onePortion.carbs * sz);
                    const mfat  = Math.round(onePortion.fat * sz);
                    const mcost = onePortion.cost * sz;
                    return `
                      <div class="p-2.5 rounded-xl bg-bg border ${mem.isMe ? 'border-coral/40' : 'border-stone-200/70'}">
                        <div class="flex items-center justify-between mb-1">
                          <div class="text-xs font-bold">${mem.name} ${mem.isMe ? '<span class="text-coral">(Tu)</span>' : ''} <span class="text-stone-400 font-normal">• ${sz}x porc.</span></div>
                          <div class="text-xs font-extrabold text-emerald-700">${fmtEur(mcost)}</div>
                        </div>
                        <div class="grid grid-cols-4 gap-1 text-center text-[11px]">
                          <div class="bg-white rounded-lg py-1"><span class="text-stone-400 block text-[10px]">Kcal</span><strong>${mkcal}</strong></div>
                          <div class="bg-white rounded-lg py-1"><span class="text-stone-400 block text-[10px]">Baltymai</span><strong>${mprot}g</strong></div>
                          <div class="bg-white rounded-lg py-1"><span class="text-stone-400 block text-[10px]">Angliav.</span><strong>${mcarb}g</strong></div>
                          <div class="bg-white rounded-lg py-1"><span class="text-stone-400 block text-[10px]">Riebalai</span><strong>${mfat}g</strong></div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>

              <div class="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 flex items-center justify-between mb-4">
                <div>
                  <div class="text-xs font-bold text-emerald-900">Visoms ${m.portions} porcijoms pagaminti</div>
                  <div class="text-[11px] text-emerald-700">Bendra maistinė vertė: ${m.kcal} kcal • B: ${m.protein}g</div>
                </div>
                <div class="text-base font-extrabold text-emerald-800">${fmtEur(m.cost)}</div>
              </div>
            `;
          })() : `
            <div class="grid grid-cols-4 gap-2 text-center mb-5">
              <div class="bg-white p-2.5 rounded-xl border border-stone-100"><div class="text-xs text-stone-400">Kcal</div><div class="font-extrabold text-sm">${m.kcal}</div></div>
              <div class="bg-white p-2.5 rounded-xl border border-stone-100"><div class="text-xs text-stone-400">Baltymai</div><div class="font-extrabold text-sm">${m.protein}g</div></div>
              <div class="bg-white p-2.5 rounded-xl border border-stone-100"><div class="text-xs text-stone-400">Angliav.</div><div class="font-extrabold text-sm">${m.carbs}g</div></div>
              <div class="bg-white p-2.5 rounded-xl border border-stone-100"><div class="text-xs text-stone-400">Kaina</div><div class="font-extrabold text-sm text-emerald-700">${fmtEur(m.cost)}</div></div>
            </div>
          `}

          <div class="flex justify-between items-center mb-2">
            <h3 class="font-bold text-sm">${isPlan && slot === 'Vakarienė' && userData.family && userData.family.enabled ? `Ingredientai visoms ${m.portions} porcijoms` : 'Ingredientai'}</h3>
            ${isPlan ? `<span class="text-[11px] text-stone-400">Paspausk ingredientą, kad keistum</span>` : ''}
          </div>
          <div class="bg-white rounded-2xl p-2 border border-stone-100 divide-y divide-stone-100 mb-5">
            ${m.items.map(it => {
              const st = getStoreById(it.best.storeId);
              return `
                <button ${isPlan ? `data-action="open-ingredient" data-slot="${slot}" data-orig="${it.origProductId}" data-cur="${it.productId}"` : ''} class="w-full text-left p-2.5 flex items-center justify-between text-sm ${isPlan ? 'hover:bg-stone-50' : ''} rounded-xl transition">
                  <div>
                    <div class="font-semibold">${it.name} <span class="text-stone-400 font-normal">${it.grams} g</span></div>
                    <div class="text-[11px] text-stone-500">
                      <span style="color:${st.color}" class="font-semibold">${st.name}</span>
                      ${it.best.isDiscount ? `<span class="ml-1 text-coral font-bold">Akcija -${it.best.percent}%</span>` : ''}
                    </div>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="font-bold">${fmtEur(it.cost)}</span>
                    ${isPlan ? '<span class="text-stone-300">›</span>' : ''}
                  </div>
                </button>
              `;
            }).join('')}
          </div>

          ${(() => {
            const mt = isPlan ? calcMealTargets(userData.profile, slot) : null;
            const built = buildStepsWithWeights(m.recipe, m.items);
            return `
              ${mt ? `
                <div class="bg-orange-50/70 border border-orange-200/70 rounded-2xl p-3 mb-4">
                  <div class="text-[11px] font-bold text-coral mb-1">Rekomenduojama norma šiam patiekalui (${slot})</div>
                  <div class="text-xs text-stone-700">~<strong>${mt.kcal} kcal</strong> • Baltymai: <strong>${mt.protein}g</strong> • Angliav.: <strong>${mt.carbs}g</strong> • Riebalai: <strong>${mt.fat}g</strong></div>
                </div>
              ` : ''}
              <h3 class="font-bold text-sm mb-1">Gaminimo eiga (su tiksliais svoriais)</h3>
              <div class="text-[11px] text-stone-500 bg-white border border-stone-100 rounded-xl p-2.5 mb-2.5">
                <strong>Paruošk iš anksto:</strong> ${built.weightSummary}
              </div>
              <ol class="space-y-2 text-sm text-stone-700 list-decimal pl-5 mb-6">
                ${built.steps.map(st => `<li>${st}</li>`).join('')}
              </ol>
            `;
          })()}
        </div>
      </div>
    `;
  }

  function renderIngredientModal() {
    if (!ui.activeIngredientModal) return '';
    const { slot, origProductId, currentProductId } = ui.activeIngredientModal;
    const entry = userData.weekPlan[ui.activeDay][slot];
    const recipe = DB.recipes.find(r => r.id === entry.recipeId);
    const origIng = recipe.ingredients.find(i => i.productId === origProductId);
    const curGrams = (entry.customGrams && entry.customGrams[origProductId] !== undefined)
      ? entry.customGrams[origProductId]
      : (origIng ? origIng.grams : 100);
    const prod = DB.products[currentProductId];
    const best = getBestPriceForProduct(currentProductId, userData.profile.stores);

    const alternatives = Object.values(DB.products).filter(
      p => p.swapGroup === prod.swapGroup && p.id !== prod.id
    ).slice(0, 6);

    return `
      <div class="fixed inset-0 z-[60] bg-black/60 flex items-end justify-center">
        <div class="w-full max-w-[480px] bg-bg rounded-t-3xl p-5 max-h-[85vh] overflow-y-auto">
          <div class="flex justify-between items-center mb-3">
            <h3 class="font-extrabold text-lg">${prod.name}</h3>
            <button data-action="close-ingredient" class="w-8 h-8 rounded-full bg-white border border-stone-200 font-bold">✕</button>
          </div>

          <div class="bg-white rounded-2xl p-4 border border-stone-100 mb-4">
            <div class="flex justify-between text-xs text-stone-500 mb-2">
              <span>Kiekis (1 porcijai)</span>
              <span class="font-bold text-ink">${curGrams} g • ${Math.round(prod.kcal * curGrams / 100)} kcal • ${fmtEur((curGrams / 1000) * best.price)}</span>
            </div>
            <input type="range" min="0" max="${Math.max(400, curGrams * 2)}" step="10" value="${curGrams}" data-action="set-ing-grams" data-slot="${slot}" data-orig="${origProductId}" class="w-full" />
            <div class="flex justify-between gap-2 mt-3">
              <button data-action="remove-ing" data-slot="${slot}" data-orig="${origProductId}" class="flex-1 py-2 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold">Pašalinti</button>
              <button data-action="dislike-ing" data-slot="${slot}" data-orig="${origProductId}" data-cur="${currentProductId}" class="flex-1 py-2 rounded-xl bg-red-50 text-red-700 text-xs font-bold">Nemėgstu šio</button>
            </div>
          </div>

          ${alternatives.length ? `
            <div class="font-bold text-xs uppercase tracking-wider text-stone-400 mb-2">Pakeisti alternatyva</div>
            <div class="space-y-2 mb-3">
              ${alternatives.map(alt => {
                const ab = getBestPriceForProduct(alt.id, userData.profile.stores);
                const st = getStoreById(ab.storeId);
                return `
                  <button data-action="swap-ing" data-slot="${slot}" data-orig="${origProductId}" data-new="${alt.id}" class="w-full bg-white p-3 rounded-xl border border-stone-100 flex items-center justify-between text-left">
                    <div>
                      <div class="text-sm font-bold">${alt.name}</div>
                      <div class="text-[11px] text-stone-500">${alt.kcal} kcal / 100g • B: ${alt.protein}g • <span style="color:${st.color}">${st.name}</span></div>
                    </div>
                    <div class="text-xs font-extrabold text-emerald-700">${fmtEur(ab.price)}/${alt.unit}</div>
                  </button>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderSwapModal() {
    if (!ui.activeSwapModal) return '';
    const slot = ui.activeSwapModal;
    const q = ui.swapSearch.toLowerCase();
    const filters = userData.family && userData.family.enabled
      ? ['Visai šeimai', 'Visi', 'Mėgstamiausi', 'Pusryčiai', 'Pietūs', 'Vakarienė', 'Užkandis', 'Daug baltymų', 'Greita', 'Taupu', 'Karšto oro gruzdintuvė']
      : ['Visi', 'Mėgstamiausi', 'Pusryčiai', 'Pietūs', 'Vakarienė', 'Užkandis', 'Daug baltymų', 'Greita', 'Taupu', 'Karšto oro gruzdintuvė'];

    const famEx = getFamilyExcluded(userData);
    const list = DB.recipes.filter(r => {
      if (q && !r.title.toLowerCase().includes(q)) return false;
      if (ui.swapFilter === 'Visai šeimai') return r.mealType === 'Vakarienė' && !r.ingredients.some(i => famEx.includes(i.productId));
      if (ui.swapFilter === 'Mėgstamiausi') return userData.favorites.includes(r.id);
      if (['Pusryčiai', 'Pietūs', 'Vakarienė', 'Užkandis'].includes(ui.swapFilter)) return r.mealType === ui.swapFilter;
      if (ui.swapFilter !== 'Visi') return r.tags.includes(ui.swapFilter);
      return true;
    });

    return `
      <div class="fixed inset-0 z-50 bg-black/50 flex items-end justify-center">
        <div class="w-full max-w-[480px] bg-bg rounded-t-3xl max-h-[88vh] overflow-y-auto p-5">
          <div class="flex justify-between items-center mb-3">
            <h2 class="text-lg font-extrabold">Keisti: ${slot} (${DAYS[ui.activeDay]})</h2>
            <button data-action="close-modals" class="w-8 h-8 rounded-full bg-white border border-stone-200 font-bold">✕</button>
          </div>
          <input type="text" placeholder="Ieškoti iš 105 receptų..." value="${ui.swapSearch}" data-action="swap-search" class="w-full p-3 rounded-xl bg-white border border-stone-200 text-sm mb-3 outline-none focus:border-coral" />
          <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-3 mb-2">
            ${filters.map(f => `
              <button data-action="set-swap-filter" data-val="${f}" class="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${ui.swapFilter === f ? 'bg-coral text-white' : 'bg-white border border-stone-200 text-stone-600'}">${f}</button>
            `).join('')}
          </div>
          <div class="grid grid-cols-2 gap-3">
            ${list.map(r => `
              <button data-action="select-swap" data-slot="${slot}" data-recipe="${r.id}" class="bg-white rounded-2xl overflow-hidden border border-stone-100 text-left shadow-sm">
                <img src="${r.image}" class="w-full h-24 object-cover" loading="lazy" onerror="this.onerror=null;this.src=window.__MEAL_FALLBACK;" />
                <div class="p-2.5">
                  <div class="text-xs font-bold leading-snug line-clamp-2 mb-1">${r.title}</div>
                  <div class="text-[11px] text-stone-400">⏱ ${r.prepTime} min. • ★ ${r.rating}</div>
                </div>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderDealRecipesModal() {
    if (!ui.activeDealRecipesModal) return '';
    const pid = ui.activeDealRecipesModal;
    const prod = DB.products[pid];
    const list = DB.recipes.filter(r => r.ingredients.some(i => i.productId === pid));
    return `
      <div class="fixed inset-0 z-50 bg-black/50 flex items-end justify-center">
        <div class="w-full max-w-[480px] bg-bg rounded-t-3xl max-h-[82vh] overflow-y-auto p-5">
          <div class="flex justify-between items-center mb-3">
            <h2 class="text-lg font-extrabold">Receptai su: ${prod.name} (${list.length})</h2>
            <button data-action="close-modals" class="w-8 h-8 rounded-full bg-white border border-stone-200 font-bold">✕</button>
          </div>
          <div class="space-y-3">
            ${list.map(r => `
              <div class="bg-white rounded-2xl p-3 border border-stone-100 flex items-center gap-3">
                <img src="${r.image}" class="w-16 h-16 rounded-xl object-cover" onerror="this.onerror=null;this.src=window.__MEAL_FALLBACK;" />
                <div class="flex-1">
                  <div class="text-xs font-bold text-coral">${r.mealType}</div>
                  <div class="text-sm font-bold leading-snug">${r.title}</div>
                  <div class="text-[11px] text-stone-400">⏱ ${r.prepTime} min. • ★ ${r.rating}</div>
                </div>
                <button data-action="apply-deal-recipe" data-recipe="${r.id}" data-mealtype="${r.mealType}" class="px-3 py-2 rounded-xl bg-coral text-white text-xs font-bold">Į planą</button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderNav() {
    const tabs = [
      { id: 'planas', label: 'Planas', icon: '🍽️' },
      { id: 'receptai', label: 'Receptai', icon: '📖' },
      { id: 'krepselis', label: 'Krepšelis', icon: '🛒' },
      { id: 'akcijos', label: 'Akcijos', icon: '🏷️' },
      { id: 'profilis', label: 'Profilis', icon: '👤' }
    ];
    return `
      <nav class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-white/95 backdrop-blur border-t border-stone-200 grid grid-cols-5 py-2 px-1 z-40">
        ${tabs.map(t => `
          <button data-action="set-tab" data-val="${t.id}" class="flex flex-col items-center py-1 ${ui.activeTab === t.id ? 'text-coral font-bold' : 'text-stone-400 font-medium'}">
            <span class="text-lg leading-none mb-1">${t.icon}</span>
            <span class="text-[10px]">${t.label}</span>
          </button>
        `).join('')}
      </nav>
    `;
  }

  function renderToast() {
    if (!ui.toast) return '';
    return `<div class="fixed top-4 left-1/2 -translate-x-1/2 z-[80] bg-ink text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-lg">${ui.toast}</div>`;
  }

  function render() {
    const root = document.getElementById('app');
    if (!ui.activeUserEmail || !userData) {
      root.innerHTML = renderAuthScreen() + renderToast();
      return;
    }
    if (!userData.onboarded) {
      root.innerHTML = renderOnboarding() + renderToast();
      return;
    }
    let content = '';
    if (ui.activeTab === 'planas') content = renderPlanTab();
    else if (ui.activeTab === 'receptai') content = renderRecipesTab();
    else if (ui.activeTab === 'krepselis') content = renderCartTab();
    else if (ui.activeTab === 'akcijos') content = renderDiscountsTab();
    else content = renderProfileTab();

    root.innerHTML = content + renderNav() + renderRecipeModal() + renderIngredientModal() + renderSwapModal() + renderDealRecipesModal() + renderToast();
  }

  // ---------- EVENTS ----------
  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'create-family-form') {
      e.preventDefault();
      if (!userData || !ui.activeUserEmail) return;
      if (!hasCloudConfig()) {
        showToast('Reikalingas Supabase ryšys!');
        return;
      }
      ensureFamilyStruct(userData);
    ensureBiometrics(userData);
      const fd = new FormData(e.target);
      const fName = (fd.get('familyName') || '').toString().trim() || 'Mūsų šeima';
      const code = generateFamilyCode();
      const myEmail = ui.activeUserEmail.toLowerCase();
      const myMember = {
        email: myEmail,
        name: userData.name || myEmail.split('@')[0],
        excluded: Array.isArray(userData.profile.excluded) ? userData.profile.excluded : [],
        portionSize: Number(userData.family.myPortionSize || 1)
      };
      const dinners = {};
      for (let d = 0; d < 7; d++) {
        if (userData.weekPlan[d] && userData.weekPlan[d]['Vakarienė']) {
          dinners[d] = userData.weekPlan[d]['Vakarienė'];
        }
      }
      try {
        await cloudSaveFamily({ code, name: fName, members: { [myEmail]: myMember }, dinners });
        userData.family.enabled = true;
        userData.family.code = code;
        userData.family.name = fName;
        userData.family.members = [myMember];
        persistUserData();
        showToast('Šeima sukurta! Kodas: ' + code);
        render();
      } catch (err) {
        console.warn(err);
        showToast('Klaida kuriant šeimą (patikrink families lentelę Supabase).');
      }
      return;
    }
    if (e.target.id === 'join-family-form') {
      e.preventDefault();
      if (!userData || !ui.activeUserEmail) return;
      if (!hasCloudConfig()) {
        showToast('Reikalingas Supabase ryšys!');
        return;
      }
      ensureFamilyStruct(userData);
    ensureBiometrics(userData);
      const fd = new FormData(e.target);
      const code = (fd.get('familyCode') || '').toString().trim().toUpperCase();
      if (!code) return;
      try {
        const fam = await cloudFetchFamily(code);
        if (!fam) {
          showToast('Šeima su kodu ' + code + ' nerasta.');
          return;
        }
        userData.family.code = code;
        userData.family.enabled = true;
        userData.family.name = fam.name || 'Mūsų šeima';
        await syncFamilyFromCloud(true, true);
        persistUserData();
        showToast('Prisijungei prie: ' + userData.family.name + '!');
        render();
      } catch (err) {
        console.warn(err);
        showToast('Nepavyko prisijungti prie šeimos.');
      }
      return;
    }
    if (e.target.id !== 'auth-form') return;
    e.preventDefault();
    const fd = new FormData(e.target);
    const email = (fd.get('email') || '').toString().trim().toLowerCase();
    const pass = (fd.get('password') || '').toString();
    const name = (fd.get('name') || '').toString().trim();
    const recovery = (fd.get('recovery') || '').toString().trim().toLowerCase();
    const users = getAllUsers();
    const cloudOn = hasCloudConfig();

    if (ui.authMode === 'register') {
      let existing = users[email] || null;
      if (cloudOn && !existing) {
        try { existing = await cloudFetchUser(email); } catch {}
      }
      if (existing) {
        ui.authError = 'Tokia paskyra jau egzistuoja. Prisijunkite!';
        render();
        return;
      }
      const newRecord = {
        passwordHash: simpleHash(pass),
        recoveryHash: simpleHash(recovery),
        data: createEmptyUserData(name || email.split('@')[0])
      };
      users[email] = newRecord;
      saveAllUsers(users);
      if (cloudOn) {
        try { await cloudSaveUser(email, newRecord); } catch {}
      }
      ui.activeUserEmail = email;
      localStorage.setItem(ACTIVE_USER_KEY, email);
      ui.authError = '';
      loadCurrentUser();
      showToast(cloudOn ? 'Paskyra sukurta ir išsaugota debesyje!' : 'Paskyra sukurta!');
      render();
    } else if (ui.authMode === 'reset') {
      let target = null;
      if (cloudOn) {
        try { target = await cloudFetchUser(email); } catch {}
      }
      if (!target) target = users[email] || null;
      if (!target) {
        ui.authError = 'Paskyra su tokiu el. paštu / vardu nerasta.';
        render();
        return;
      }
      const hasRecovery = !!target.recoveryHash;
      const valid = hasRecovery
        ? target.recoveryHash === simpleHash(recovery)
        : (target.data && target.data.name && target.data.name.trim().toLowerCase() === recovery);
      if (!valid) {
        ui.authError = hasRecovery
          ? 'Neteisingas atsarginis žodis.'
          : 'Neteisingas vardas (šiai senesnei paskyrai įvesk savo vardą).';
        render();
        return;
      }
      target.passwordHash = simpleHash(pass);
      if (!hasRecovery) target.recoveryHash = simpleHash(recovery);
      users[email] = target;
      saveAllUsers(users);
      if (cloudOn) {
        try { await cloudSaveUser(email, target); } catch {}
      }
      ui.authMode = 'login';
      ui.authError = '';
      showToast('Slaptažodis pakeistas! Dabar prisijunk.');
      render();
    } else {
      let target = null;
      if (cloudOn) {
        try { target = await cloudFetchUser(email); } catch {}
      }
      if (!target) target = users[email] || null;

      if (!target || target.passwordHash !== simpleHash(pass)) {
        ui.authError = cloudOn
          ? 'Neteisingas el. paštas arba slaptažodis.'
          : 'Neteisingas el. paštas arba slaptažodis (arba paskyra sukurta kitame įrenginyje — prijunk Supabase config.js faile).';
        render();
        return;
      }
      users[email] = target;
      saveAllUsers(users);
      ui.activeUserEmail = email;
      localStorage.setItem(ACTIVE_USER_KEY, email);
      ui.authError = '';
      loadCurrentUser();
      syncFamilyFromCloud(false, true);
      showToast('Sveikas sugrįžęs, ' + userData.name + '!');
      render();
    }
  });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;

    if (action === 'set-auth-mode') { ui.authMode = el.dataset.val; ui.authError = ''; render(); return; }
    if (action === 'quick-login') {
      ui.activeUserEmail = el.dataset.email;
      localStorage.setItem(ACTIVE_USER_KEY, ui.activeUserEmail);
      loadCurrentUser();
      syncCloudUserData('load').then(() => syncFamilyFromCloud(false, true));
      render();
      return;
    }
    if (action === 'logout') {
      ui.activeUserEmail = null;
      userData = null;
      localStorage.removeItem(ACTIVE_USER_KEY);
      render();
      return;
    }

    if (!userData) return;

    if (action === 'toggle-fav') {
      e.stopPropagation();
      const rid = el.dataset.recipe;
      const idx = userData.favorites.indexOf(rid);
      if (idx >= 0) userData.favorites.splice(idx, 1);
      else userData.favorites.push(rid);
    }
    else if (action === 'set-goal') { userData.profile.goal = el.dataset.val; }
    else if (action === 'set-bio') { userData.profile[el.dataset.field] = el.dataset.val; }
    else if (action === 'toggle-store') {
      const id = el.dataset.val;
      const idx = userData.profile.stores.indexOf(id);
      if (idx >= 0 && userData.profile.stores.length > 1) userData.profile.stores.splice(idx, 1);
      else if (idx < 0) userData.profile.stores.push(id);
    }
    else if (action === 'toggle-exclude') {
      const id = el.dataset.val;
      const idx = userData.profile.excluded.indexOf(id);
      if (idx >= 0) userData.profile.excluded.splice(idx, 1);
      else userData.profile.excluded.push(id);
      if (userData.family && userData.family.code) syncFamilyFromCloud(true, true);
    }
    else if (action === 'toggle-equip') {
      const eq = el.dataset.val;
      const idx = userData.profile.equipment.indexOf(eq);
      if (idx >= 0) userData.profile.equipment.splice(idx, 1);
      else userData.profile.equipment.push(eq);
    }
    else if (action === 'set-snacks') { userData.profile.snacksPerDay = Number(el.dataset.val); }
    else if (action === 'next-step') { userData.onboardingStep = Math.min(6, userData.onboardingStep + 1); }
    else if (action === 'prev-step') { userData.onboardingStep = Math.max(1, userData.onboardingStep - 1); }
    else if (action === 'finish-onboarding') {
      userData.weekPlan = buildDefaultWeekPlan(userData.profile.excluded, 0, null, null, userData.profile);
      userData.onboarded = true;
      saveDietSnapshot();
      showToast('Dieta išsaugota paskyroje!');
    }
    else if (action === 'set-tab') { ui.activeTab = el.dataset.val; window.scrollTo(0, 0); }
    else if (action === 'set-day') { ui.activeDay = Number(el.dataset.val); }
    else if (action === 'log-meal') {
      const key = `${ui.activeDay}_${el.dataset.slot}`;
      const st = el.dataset.status;
      userData.dayLogs[key] = userData.dayLogs[key] === st ? null : st;
    }
    else if (action === 'open-plan-recipe') { ui.activeRecipeModal = { mode: 'plan', slot: el.dataset.slot }; }
    else if (action === 'open-browse-recipe') { ui.activeRecipeModal = { mode: 'browse', recipeId: el.dataset.recipe }; }
    else if (action === 'open-ingredient') {
      ui.activeIngredientModal = {
        slot: el.dataset.slot,
        origProductId: el.dataset.orig,
        currentProductId: el.dataset.cur
      };
    }
    else if (action === 'close-ingredient') { ui.activeIngredientModal = null; }
    else if (action === 'remove-ing') {
      const entry = userData.weekPlan[ui.activeDay][el.dataset.slot];
      entry.customGrams[el.dataset.orig] = 0;
      if (el.dataset.slot === 'Vakarienė') pushFamilyDinnersToCloud();
      ui.activeIngredientModal = null;
    }
    else if (action === 'dislike-ing') {
      if (!userData.profile.excluded.includes(el.dataset.cur)) userData.profile.excluded.push(el.dataset.cur);
      const entry = userData.weekPlan[ui.activeDay][el.dataset.slot];
      entry.customGrams[el.dataset.orig] = 0;
      if (el.dataset.slot === 'Vakarienė') pushFamilyDinnersToCloud();
      ui.activeIngredientModal = null;
    }
    else if (action === 'swap-ing') {
      const entry = userData.weekPlan[ui.activeDay][el.dataset.slot];
      entry.swapped[el.dataset.orig] = el.dataset.new;
      if (el.dataset.slot === 'Vakarienė') pushFamilyDinnersToCloud();
      ui.activeIngredientModal.currentProductId = el.dataset.new;
    }
    else if (action === 'open-swap') {
      ui.activeSwapModal = el.dataset.slot;
      ui.swapSearch = '';
      ui.swapFilter = (el.dataset.slot === 'Vakarienė' && userData.family && userData.family.enabled) ? 'Visai šeimai' : el.dataset.slot;
    }
    else if (action === 'set-swap-filter') { ui.swapFilter = el.dataset.val; }
    else if (action === 'set-recipe-filter') { ui.recipeFilter = el.dataset.val; }
    else if (action === 'open-deal-recipes') { ui.activeDealRecipesModal = el.dataset.product; }
    else if (action === 'apply-deal-recipe') {
      const slot = el.dataset.mealtype;
      const dlRec = DB.recipes.find(r => r.id === el.dataset.recipe);
      const defPortions = (slot === 'Vakarienė' && userData.family && userData.family.enabled) ? getFamilyDinnerPortions(userData, ui.activeDay) : calcPersonalizedPortions(dlRec, userData.profile, slot);
      userData.weekPlan[ui.activeDay][slot] = { recipeId: el.dataset.recipe, portions: defPortions, customGrams: {}, swapped: {} };
      if (slot === 'Vakarienė') pushFamilyDinnersToCloud();
      ui.activeDealRecipesModal = null;
      ui.activeRecipeModal = null;
      ui.activeTab = 'planas';
      showToast('Receptas pridėtas į ' + DAYS[ui.activeDay] + ' planą!');
    }
    else if (action === 'close-modals') {
      ui.activeRecipeModal = null;
      ui.activeIngredientModal = null;
      ui.activeSwapModal = null;
      ui.activeDealRecipesModal = null;
    }
    else if (action === 'change-portions') {
      const entry = userData.weekPlan[ui.activeDay][el.dataset.slot];
      entry.portions = Math.max(0.5, Math.min(12, entry.portions + Number(el.dataset.delta)));
      if (el.dataset.slot === 'Vakarienė') pushFamilyDinnersToCloud();
    }
    else if (action === 'select-swap') {
      const swRec = DB.recipes.find(r => r.id === el.dataset.recipe);
      const defPortions = (el.dataset.slot === 'Vakarienė' && userData.family && userData.family.enabled) ? getFamilyDinnerPortions(userData, ui.activeDay) : calcPersonalizedPortions(swRec, userData.profile, el.dataset.slot);
      userData.weekPlan[ui.activeDay][el.dataset.slot] = { recipeId: el.dataset.recipe, portions: defPortions, customGrams: {}, swapped: {} };
      if (el.dataset.slot === 'Vakarienė') pushFamilyDinnersToCloud();
      ui.activeSwapModal = null;
    }
    else if (action === 'set-shop-mode') { userData.shopMode = el.dataset.val; }
    else if (action === 'filter-discount-store') { ui.discountStoreFilter = el.dataset.val; }
    else if (action === 'save-diet-snapshot') {
      saveDietSnapshot();
      showToast('Dabartinė dieta išsaugota istorijoje!');
    }
    else if (action === 'restore-snapshot') {
      const snap = userData.savedDiets.find(s => s.id === el.dataset.id);
      if (snap) {
        userData.profile = structuredClone(snap.profile);
        userData.weekPlan = structuredClone(snap.weekPlan);
        ui.activeTab = 'planas';
        showToast('Atkurta dieta: ' + snap.label);
      }
    }
    else if (action === 'delete-snapshot') {
      userData.savedDiets = userData.savedDiets.filter(s => s.id !== el.dataset.id);
    }
    else if (action === 'regenerate-week') {
      const offset = Math.floor(Math.random() * 20) + 1;
      const famEx = userData.family && userData.family.enabled ? getFamilyExcluded(userData) : null;
      const famPortions = getFamilyDinnerPortions(userData);
      userData.weekPlan = buildDefaultWeekPlan(userData.profile.excluded, offset, famEx, (userData.family && userData.family.enabled) ? famPortions : null, userData.profile);
      if (userData.family && userData.family.enabled) pushFamilyDinnersToCloud();
      ui.activeTab = 'planas';
      showToast('Sugeneruotas naujas 7 dienų planas!');
    }
    else if (action === 'restart-onboarding') { userData.onboarded = false; userData.onboardingStep = 1; }
    else if (action === 'personalize-all-portions') {
      const famOn = Boolean(userData.family && userData.family.enabled);
      for (let d = 0; d < 7; d++) {
        for (const slot of ['Pusryčiai', 'Pietūs', 'Vakarienė', 'Užkandis']) {
          if (!userData.weekPlan[d] || !userData.weekPlan[d][slot]) continue;
          if (famOn && slot === 'Vakarienė') continue; // keep family dinner portions
          const rec = DB.recipes.find(r => r.id === userData.weekPlan[d][slot].recipeId);
          if (rec) {
            userData.weekPlan[d][slot].portions = calcPersonalizedPortions(rec, userData.profile, slot);
          }
        }
      }
      ui.activeTab = 'planas';
      showToast('Porcijos pritaikytos pagal tavo duomenis!');
    }
    else if (action === 'reset-day') { userData.dayLogs = {}; showToast('Žymėjimai išvalyti'); }
    else if (action === 'toggle-my-dinner-skip') {
      const k = `${ui.activeDay}_Vakarienė_skip_dinner`;
      userData.dayLogs[k] = !userData.dayLogs[k];
      const nextPortions = getFamilyDinnerPortions(userData, ui.activeDay);
      if (userData.weekPlan[ui.activeDay] && userData.weekPlan[ui.activeDay]['Vakarienė']) {
        userData.weekPlan[ui.activeDay]['Vakarienė'].portions = nextPortions;
      }
      pushFamilyDinnersToCloud();
      showToast(userData.dayLogs[k] ? 'Šiandien vakarienės nevalgysi (porcijos perskaičiuotos)' : 'Vakarienės porcija grąžinta');
    }
    else if (action === 'copy-cart-list') {
      const slots = getActiveSlots();
      const totals = {};
      for (let d = 0; d < 7; d++) {
        for (const slot of slots) {
          const m = calcPlanSlotMetrics(d, slot);
          for (const item of m.items) totals[item.productId] = (totals[item.productId] || 0) + item.grams;
        }
      }
      const lines = Object.entries(totals).map(([pid, g]) => {
        const prod = DB.products[pid];
        if (!prod) return null;
        const qty = g >= 1000 ? (g / 1000).toFixed(2).replace('.', ',') + ' ' + prod.unit : g + ' g';
        return `- ${prod.name}: ${qty}`;
      }).filter(Boolean);
      const txt = 'Mitybos Planas LT — Pirkinių sąrašas:\n' + lines.join('\n');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).catch(() => {});
      }
      showToast('Pirkinių sąrašas nukopijuotas!');
      return;
    }
    else if (action === 'sync-family-now') {
      syncFamilyFromCloud(true, false);
      return;
    }
    else if (action === 'leave-family') {
      ensureFamilyStruct(userData);
    ensureBiometrics(userData);
      const oldCode = userData.family.code;
      const myEmail = (ui.activeUserEmail || '').toLowerCase();
      userData.family = { enabled: false, code: null, name: '', myPortionSize: 1, members: [] };
      if (oldCode && hasCloudConfig()) {
        cloudFetchFamily(oldCode).then(fam => {
          if (fam && fam.members && fam.members[myEmail]) {
            delete fam.members[myEmail];
            return cloudSaveFamily(fam);
          }
        }).catch(() => {});
      }
      showToast('Palikai šeimos grupę.');
    }
    else if (action === 'set-my-family-portion') {
      ensureFamilyStruct(userData);
    ensureBiometrics(userData);
      userData.family.myPortionSize = Number(el.dataset.val);
      syncFamilyFromCloud(true, true);
    }
    else if (action === 'apply-family-dinners') {
      ensureFamilyStruct(userData);
    ensureBiometrics(userData);
      const famEx = getFamilyExcluded(userData);
      const famPortions = getFamilyDinnerPortions(userData);
      const safeDinners = DB.recipes.filter(r => r.mealType === 'Vakarienė' && !r.ingredients.some(i => famEx.includes(i.productId)));
      if (safeDinners.length === 0) {
        showToast('Per daug apribojimų — nerasta tinkamų vakarienių!');
      } else {
        for (let d = 0; d < 7; d++) {
          userData.weekPlan[d]['Vakarienė'] = {
            recipeId: safeDinners[d % safeDinners.length].id,
            portions: famPortions,
            customGrams: {},
            swapped: {}
          };
        }
        pushFamilyDinnersToCloud();
        ui.activeTab = 'planas';
        showToast(`Visos 7 vakarienės pritaikytos šeimai (${famPortions} porc.)!`);
      }
    }
    else return;

    persistUserData();
    render();
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    const action = el.dataset.action;
    if (!action) return;
    if (action === 'set-budget' && userData) { userData.profile.weeklyBudget = Number(el.value); persistUserData(); render(); }
    else if (action === 'set-bio-input' && userData) { userData.profile[el.dataset.field] = Number(el.value); persistUserData(); render(); }
    else if (action === 'swap-search') { ui.swapSearch = el.value; render(); }
    else if (action === 'recipe-search') { ui.recipeSearch = el.value; render(); }
    else if (action === 'set-ing-grams' && userData) {
      const entry = userData.weekPlan[ui.activeDay][el.dataset.slot];
      entry.customGrams[el.dataset.orig] = Number(el.value);
      persistUserData();
      render();
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    const action = el.dataset.action;
    if (!action || !userData) return;
    if (action === 'toggle-loyalty') { userData.profile.hasLoyalty = el.checked; persistUserData(); render(); }
    else if (action === 'set-bio-select') { userData.profile[el.dataset.field] = el.value; persistUserData(); render(); }
    else if (action === 'toggle-family-mode') {
      ensureFamilyStruct(userData);
    ensureBiometrics(userData);
      userData.family.enabled = el.checked;
      persistUserData();
      render();
    }
    else if (action === 'toggle-cart-item') { userData.checkedItems[el.dataset.val] = el.checked; persistUserData(); render(); }
  });

  if (DB && Array.isArray(DB.recipes)) {
    DB.recipes.forEach(r => { r.image = getRecipeImage(r); });
  }
  loadCurrentUser();
  render();
  if (ui.activeUserEmail) { syncCloudUserData('load').then(() => syncFamilyFromCloud(false, true)); }
  trySyncSupabasePrices();
})();
