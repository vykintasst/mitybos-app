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

  function buildDefaultWeekPlan(excludedIds = [], seedOffset = 0) {
    const isAllowed = (r) => !r.ingredients.some(i => excludedIds.includes(i.productId));
    const byType = (type) => {
      const filtered = DB.recipes.filter(r => r.mealType === type && isAllowed(r));
      return filtered.length ? filtered : DB.recipes.filter(r => r.mealType === type);
    };
    const bList = byType('Pusryčiai');
    const lList = byType('Pietūs');
    const dList = byType('Vakarienė');
    const sList = byType('Užkandis');

    const week = {};
    for (let i = 0; i < 7; i++) {
      week[i] = {
        Pusryčiai: { recipeId: bList[(i + seedOffset) % bList.length].id, portions: 1, customGrams: {}, swapped: {} },
        Pietūs:    { recipeId: lList[(i + seedOffset) % lList.length].id, portions: 1, customGrams: {}, swapped: {} },
        Vakarienė: { recipeId: dList[(i + seedOffset) % dList.length].id, portions: 1, customGrams: {}, swapped: {} },
        Užkandis:  { recipeId: sList[(i + seedOffset) % sList.length].id, portions: 1, customGrams: {}, swapped: {} }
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
      savedDiets: [],
      shopMode: 'single',
      lastSaved: new Date().toISOString()
    };
  }

  let ui = {
    authMode: 'login',
    authError: '',
    activeUserEmail: localStorage.getItem(ACTIVE_USER_KEY) || null,
    activeTab: 'planas',
    activeDay: 0,
    discountStoreFilter: 'all',
    recipeSearch: '',
    recipeFilter: 'Visi',
    activeRecipeModal: null,
    activeIngredientModal: null,
    activeSwapModal: null,
    activeDealRecipesModal: null,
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
      label: customLabel || `${userData.profile.goal} (${userData.profile.weeklyBudget} €/sav.)`, profile: structuredClone(userData.profile), weekPlan: structuredClone(userData.weekPlan) }; userData.savedDiets.unshift(snap); if (userData.savedDiets.length > 15) userData.savedDiets.pop(); persistUserData(); }  // ---------- SUPABASE CLOUD AUTH & SYNC ---------- function hasCloudConfig() { const cfg = window.APP_CONFIG; return Boolean(cfg && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY); }  async function cloudFetchUser(emailKey) { if (!hasCloudConfig()) return null; const cfg = window.APP_CONFIG; const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/user_data?user_key=eq.${encodeURIComponent(emailKey)}&select=payload`, { headers: { apikey: cfg.SUPABASE_ANON_KEY, Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error('Cloud fetch failed: ' + res.status);
    const rows = await res.json();
    if (!rows.length || !rows[0].payload) return null;
    const p = rows[0].payload;
    if (p && p.data && p.passwordHash) return p;
    return { passwordHash: null, recoveryHash: null, data: p };
  }

  async function cloudSaveUser(emailKey, userRecord) {
    if (!hasCloudConfig()) return;
    const cfg = window.APP_CONFIG;
    await fetch(`${cfg.SUPABASE_URL}/rest/v1/user_data`, { method: 'POST', headers: { apikey: cfg.SUPABASE_ANON_KEY, Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`,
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

  async function trySyncSupabasePrices() {
    const cfg = window.APP_CONFIG;
    if (!cfg || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return;
    try {
      const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/store_prices?select=*`, { headers: { apikey: cfg.SUPABASE_ANON_KEY, Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`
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
      body = `
        <h1 class="text-2xl font-bold mb-2">Labas, ${userData.name}! Koks tavo tikslas?</h1>
        <p class="text-stone-500 text-sm mb-6">Tavo pasirinkimai bus automatiškai išsaugoti paskyroje.</p>
        <div class="space-y-3">
          ${goals.map(g => `
            <button data-action="set-goal" data-val="${g.id}" class="w-full text-left p-4 rounded-2xl border-2 transition flex items-center gap-4 ${p.goal === g.id ? 'border-coral bg-orange-50/60' : 'border-stone-200 bg-white'}">
              <span class="text-2xl">${g.emoji}</span>
              <div>
                <div class="font-semibold">${g.id}</div>
                <div class="text-xs text-stone-500">${g.desc}</div>
              </div>
            </button>
          `).join('')}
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
      const targetKcal = p.goal === 'Numesti svorio' ? 2100 : p.goal === 'Priaugti raumenų' ? 2750 : 2400;
      const targetProt = p.goal === 'Priaugti raumenų' ? 165 : 145;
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
          <div class="flex justify-between py-2 border-b border-stone-100"><span class="text-stone-500">Savaitės biudžetas</span><span class="font
