(() => {
  const cfg = window.OMIKUJI_CONFIG || {};
  const $ = id => document.getElementById(id);
  const configured = cfg.supabaseUrl && !cfg.supabaseUrl.startsWith("YOUR_") &&
    cfg.supabaseAnonKey && !cfg.supabaseAnonKey.startsWith("YOUR_") && window.supabase;
  if (!configured) $("setup-warning").hidden = false;
  if (!configured) return;

  const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  let results = [];
  let mode = "equal";
  const Core = window.ROULETTE_CORE;
  let saving = false;
  let loggingIn = false;
  const ACCOUNT_DOMAIN = "@omikuji.example.com";
  const accountEmail = raw => {
    const value = raw.trim().toLowerCase();
    // Existing manager accounts retain their email-based login.
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return value;
    if (/^[a-z0-9][a-z0-9_-]{2,31}$/.test(value)) return value + ACCOUNT_DOMAIN;
    return null;
  };
  const FX = window.OMIKUJI_EFFECTS;
  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  function resetEven() {
    if(!results.length)return;
    const tenths=Core.equalTenths(results.length);
    results.forEach((item,i)=>{item.probability=tenths[i]});
  }
  function render() {
    $("mode-equal").checked=mode==="equal";
    $("mode-weighted").checked=mode==="weighted";
    $("even-button").hidden=mode==="equal";
    $("add-button").disabled=results.length>=Core.MAX_ITEMS||saving;
    $("rows").innerHTML = results.map((item, i) => `
      <div class="fortune-row" data-index="${i}">
        <label class="name-field">項目名<input class="name-input" maxlength="20" value="${escapeHtml(item.name)}" aria-label="項目名 ${i+1}"></label>
        <label class="prob-field">確率（%）${mode==="equal"?`<span class="equal-readout">${Core.displayProbability({probability:1/results.length},"equal")}</span>`:`<input class="prob-input" type="number" min="0" max="100" step="0.1" value="${item.probability<0?"":(item.probability/10).toFixed(1)}" aria-label="確率 ${i+1}">`}</label>
        <label class="effect-field">演出<select class="effect-input" aria-label="演出 ${i+1}">${FX.modes.map(m => `<option value="${m.id}" ${item.effect === m.id ? "selected" : ""}>${m.label}</option>`).join("")}</select></label>
        <button type="button" class="delete-button" aria-label="削除 ${i+1}" ${results.length<=1?"disabled":""}>削除</button>
        <label class="reward-field">配信特典（任意）<input class="reward-input" maxlength="100" placeholder="例：イラスト券、写真" value="${escapeHtml(item.reward || "")}" aria-label="配信特典 ${i+1}"></label>
        <img class="effect-thumb" src="${FX.get(item.effect).art || "miko-v65-normal1.webp"}" alt="${FX.get(item.effect).label}" width="58" height="58">
      </div>`).join("");
    $("rows").querySelectorAll(".fortune-row").forEach(row => {
      const i = Number(row.dataset.index);
      row.querySelector(".name-input").addEventListener("input", e => { results[i].name = e.target.value; validate(); });
      row.querySelector(".prob-input")?.addEventListener("input", e => {
        const n = Number(e.target.value);
        results[i].probability = e.target.value !== "" && e.target.validity.valid && Number.isFinite(n) ? Math.round(n * 10) : -1;
        validate();
      });
      row.querySelector(".effect-input").addEventListener("change", e => {
        results[i].effect = FX.normalize(e.target.value);
        const mode = FX.get(results[i].effect);
        row.querySelector(".effect-thumb").src = mode.art || "miko-v65-normal1.webp";
        row.querySelector(".effect-thumb").alt = mode.label;
        validate();
      });
      row.querySelector(".reward-input").addEventListener("input", e => { results[i].reward = e.target.value; validate(); });
      row.querySelector(".delete-button").addEventListener("click", () => {
        if(results.length<=1)return; results.splice(i, 1); if(mode==="equal")resetEven(); render();
      });
    });
    validate();
  }
  function validate() {
    const total=results.reduce((sum,r)=>sum+(Number.isInteger(r.probability)&&r.probability>=0?r.probability:0),0);
    $("total").textContent=mode==="equal"?(results.length?"100%（均等）":"0%"):(total/10).toFixed(1)+"%";
    const namesOK=results.length>0&&results.every(x=>x.name.trim().length>0&&x.name.trim().length<=20);
    const valuesOK=mode==="equal"||results.every(x=>Number.isInteger(x.probability)&&x.probability>=0&&x.probability<=1000);
    const rewardsOK=results.every(x=>typeof x.reward==="string"&&x.reward.length<=100);
    const ok=namesOK&&valuesOK&&rewardsOK&&(mode==="equal"||total===1000);
    $("validation").textContent=ok?(mode==="equal"?"✓ 各項目の確率：1/"+results.length:"✓ 合計100.0%です"):
      !namesOK?"項目名を1〜20文字で入力してください。":!valuesOK?"確率は0.0〜100.0%で入力してください。":!rewardsOK?"配信特典は100文字以内にしてください。":"合計を100.0%にしてください。";
    $("validation").className="status "+(ok?"success":"error");
    $("save-button").disabled=!ok||saving;
    return ok;
  }
  $("mode-equal").addEventListener("change",()=>{
    mode="equal";if(results.some(x=>!Number.isInteger(x.probability)||x.probability<0||x.probability>1000))resetEven(); render();
  });
  $("mode-weighted").addEventListener("change",()=>{
    mode="weighted";
    if(results.some(x=>!Number.isInteger(x.probability)||x.probability<0||x.probability>1000)||results.reduce((sum,x)=>sum+x.probability,0)!==1000)resetEven();
    render();
  });
  $("even-button").addEventListener("click",()=>{resetEven();render();});
  async function load() {
    $("login-status").textContent = "設定を読み込んでいます…";
    const { data, error } = await client.from("roulette_settings").select("mode,results").eq("id", 1).single();
    if (error || !Core.valid(data)) {
      $("login-status").textContent = "初期設定を読み込めません。ルーレット用のSQL設定を確認してください。";
      return;
    }
    mode = data.mode;
    results = (data.results || []).map(x => ({...x, effect: FX.normalize(x.effect), reward: typeof x.reward === "string" ? x.reward : ""}));
    $("login-panel").hidden = true;
    $("settings-panel").hidden = false;
    render();
  }
  async function verifyManager() {
    const { data: authData, error: authError } = await client.auth.getUser();
    const user = authData?.user;
    if (authError || !user?.id) {
      $("login-status").textContent = "ログイン状態を確認できません。もう一度ログインしてください。";
      return false;
    }
    // Membership records are read-only and RLS permits each user to see only their own record.
    const { data: membership, error } = await client.from("omikuji_admins")
      .select("user_id").eq("user_id", user.id).maybeSingle();
    if (error) {
      $("login-status").textContent = "管理者権限を確認できません。Supabaseの管理者設定を確認してください。";
      return false;
    }
    if (!membership || membership.user_id !== user.id) {
      await client.auth.signOut();
      $("login-status").textContent = "このアカウントには管理者権限がありません。";
      return false;
    }
    const email = String(user.email || "");
    $("account-display").textContent = "ログイン中：" + (email.endsWith(ACCOUNT_DOMAIN)
      ? email.slice(0, -ACCOUNT_DOMAIN.length) : email || "管理者");
    return true;
  }
  async function checkSession() {
    try {
      const { data, error } = await client.auth.getSession();
      if (!error && data?.session && await verifyManager()) await load();
    } catch(e) {
      $("login-status").textContent = "ログイン状態を確認できません。再試行してください。";
    }
  }
  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    if (loggingIn) return;
    const email = accountEmail($("account-name").value);
    const password = $("password").value;
    if (!email || !password) {
      $("login-status").textContent = "アカウント名（半角英数字・_・-、3〜32文字）とパスワードを入力してください。";
      return;
    }
    loggingIn = true;
    $("login-button").disabled = true;
    $("login-status").textContent = "ログイン中…";
    try {
      const { error } = await client.auth.signInWithPassword({email, password});
      if (error) {
        $("login-status").textContent = "ログインできませんでした。アカウント名とパスワードを確認してください。";
        return;
      }
      if (await verifyManager()) {
        $("password").value = "";
        await load();
      }
    } catch(e) {
      $("login-status").textContent = "通信に失敗しました。もう一度お試しください。";
    } finally {
      loggingIn = false;
      $("login-button").disabled = false;
    }
  });
  $("logout-button").addEventListener("click", async () => {
    $("logout-button").disabled = true;
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      $("settings-panel").hidden = true;
      $("login-panel").hidden = false;
      $("password").value = "";
      $("account-display").textContent = "";
      $("login-status").textContent = "ログアウトしました。";
    } catch(e) {
      $("save-status").textContent = "ログアウトできませんでした。再試行してください。";
    } finally {
      $("logout-button").disabled = false;
    }
  });
  $("add-button").addEventListener("click", () => {
    if (results.length >= Core.MAX_ITEMS) { $("save-status").textContent = "結果は最大20件までです。"; return; }
    results.push({name:"新しい項目", probability:0, effect:"normal", reward:""}); if(mode==="equal")resetEven(); render();
  });
  $("save-button").addEventListener("click", async () => {
    if (saving || !validate()) return;
    saving = true;
    $("save-button").disabled = true;
    const controls = $("settings-panel").querySelectorAll("input,select,button");
    controls.forEach(el => el.disabled = true);
    $("save-status").textContent = "保存しています…";
    if(mode==="equal" && results.some(x=>!Number.isInteger(x.probability)||x.probability<0||x.probability>1000))resetEven();
    const clean = results.map(x => ({name:x.name.trim(), probability:x.probability, effect:FX.normalize(x.effect), reward:x.reward.trim()}));
    try {
      const { data, error } = await client.from("roulette_settings").update({mode,results:clean,updated_at:new Date().toISOString()}).eq("id",1).select("mode,results").single();
      if (error || data?.mode !== mode || !Array.isArray(data?.results) || data.results.length !== clean.length || !clean.every((row,i) => Object.keys(row).every(key => row[key] === data.results[i][key]))) throw new Error("保存内容を確認できません");
      results = clean;
      render();
      $("save-status").textContent = "保存しました。公開ページに反映されます。";
      $("save-status").className = "status success";
    } catch(e) {
      $("save-status").textContent = "保存を確認できませんでした。通信・管理者権限を確認して再試行してください。";
      $("save-status").className = "status error";
    } finally {
      saving = false;
      $("settings-panel").querySelectorAll("input,select,button").forEach(el => el.disabled = false);
      render();
    }
  });
  $("login-button").disabled = true;
  checkSession().finally(() => { $("login-button").disabled = false; });
})();
