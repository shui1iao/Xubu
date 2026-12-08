/* Optional WebAuthn UI; no app.js globals or automatic WebAuthn calls. */
(() => {
  'use strict';
  const login = document.getElementById('login');
  const app = document.getElementById('app');
  const view = document.getElementById('view');
  const loginBox = document.getElementById('pkLogin');
  const loginButton = document.getElementById('pkLoginBtn');
  const loginStatus = document.getElementById('pkLoginStatus');
  const passwordButton = document.querySelector('#loginForm button[type=submit]');
  const supported = window.isSecureContext && location.protocol === 'https:' &&
    typeof window.PublicKeyCredential === 'function' && typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function';
  const unsupported = '当前浏览器或环境不支持通行密钥，请使用密码登录。';

  function decode(value) {
    return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  }
  function encode(value) {
    let raw = '';
    for (const n of new Uint8Array(value)) raw += String.fromCharCode(n);
    return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function browserOptions(options, create) {
    const publicKey = {...options, challenge: decode(options.challenge)};
    const ids = descriptors => descriptors.map(d => ({...d, id: decode(d.id)}));
    if (create) {
      publicKey.user = {...options.user, id: decode(options.user.id)};
      publicKey.excludeCredentials = ids(options.excludeCredentials || []);
    } else {
      publicKey.allowCredentials = ids(options.allowCredentials || []);
    }
    return publicKey;
  }
  function responseJSON(credential, create) {
    if (!credential) throw new Error('未获得通行密钥，请重试或使用密码。');
    const r = credential.response;
    const response = {clientDataJSON: encode(r.clientDataJSON)};
    if (create) {
      response.attestationObject = encode(r.attestationObject);
    } else {
      response.authenticatorData = encode(r.authenticatorData);
      response.signature = encode(r.signature);
      response.userHandle = r.userHandle === null ? null : encode(r.userHandle);
    }
    return {type: credential.type, id: credential.id, rawId: encode(credential.rawId), response};
  }

  async function api(path = '', {method = 'GET', data, signal} = {}) {
    let res;
    try {
      res = await fetch('/api/passkeys' + path, {method, signal, credentials: 'same-origin', mode: 'same-origin',
        cache: 'no-store', redirect: 'error',
        ...(data === undefined ? {} : {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)})});
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new Error('无法确认服务器响应；请刷新列表核对，或使用密码登录。');
    }
    const value = await res.json().catch(() => null);
    if (!res.ok || !value) throw new Error(value?.error || '服务暂时不可用，请重试。');
    return value;
  }
  async function perform(create, data, signal) {
    const flow = create ? '/register' : '/login';
    const {ceremony, publicKey} = await api(flow + '/options', {method: 'POST', data, signal});
    const options = {publicKey: browserOptions(publicKey, create), signal};
    const credential = create ? await navigator.credentials.create(options) : await navigator.credentials.get(options);
    return api(flow + '/verify', {method: 'POST', data: {ceremony, credential: responseJSON(credential, create)}, signal});
  }
  function errorText(e) {
    if (e.name === 'NotAllowedError' || e.name === 'AbortError') {
      return '操作已取消、超时，或没有可用的通行密钥。可以重试或使用密码。';
    }
    if (e.name === 'InvalidStateError') return '该设备可能已保存此通行密钥，请检查列表。';
    if (e.name === 'NotSupportedError' || e.name === 'SecurityError') return unsupported;
    return e.message || '通行密钥操作未完成，请重试。';
  }

  let signingIn = null;
  loginBox.hidden = false;
  loginButton.disabled = !supported;
  if (!supported) loginStatus.textContent = unsupported;
  loginButton.addEventListener('click', async () => {
    if (login.hidden || !supported || signingIn || passwordButton.disabled) return;
    signingIn = new AbortController();
    loginButton.disabled = passwordButton.disabled = true;
    loginStatus.textContent = '请在浏览器中选择通行密钥并验证。';
    try {
      const answer = await perform(false, {}, signingIn.signal);
      if (answer.authenticated !== true) throw new Error('未能确认登录，请使用密码登录。');
      // Reuse the existing app bootstrap and session check; no app.js hook.
      location.reload();
    } catch (e) {
      if (!login.hidden) loginStatus.textContent = errorText(e);
    } finally {
      signingIn = null;
      loginButton.disabled = passwordButton.disabled = false;
    }
  });

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(text, action, style = 'ghost') {
    const b = el('button', text, `btn ${style} sm`);
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }
  const dateFormat = new Intl.DateTimeFormat('zh-CN', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai'});
  function timeText(raw) {
    const date = new Date(raw);
    return raw && !Number.isNaN(+date) ? `${dateFormat.format(date)}（北京时间）` : '从未使用';
  }

  function management() {
    const section = el('section', '', 'panel pk-panel');
    section.setAttribute('aria-labelledby', 'pkTitle');
    const title = el('h2', '通行密钥');
    title.id = 'pkTitle';
    const head = el('div', '', 'panel-h');
    head.append(title);
    const content = el('div', '', 'panel-b pk-body');
    section.append(head, content);
    const about = el('p', '用设备解锁登录，密码仍可用。', 'pk-help');
    const list = el('ul', '', 'pk-list');
    const status = el('p', '', 'pk-status');
    status.setAttribute('role', 'status');
    const form = el('form', '', 'pk-form');
    const input = el('input');
    input.type = 'text';
    input.maxLength = 64;
    input.required = true;
    input.autocomplete = 'off';
    input.placeholder = '如：我的手机';
    const label = el('label', '', 'f');
    label.append(el('span', '新密钥名称'), input);
    const add = el('button', '添加', 'btn ghost sm');
    add.type = 'submit';
    form.append(label, add);
    form.hidden = !supported;
    const refresh = button('刷新', () => void run(load));
    head.append(refresh);
    content.append(about, list, form);
    if (!supported) content.append(el('p', '此浏览器不支持添加通行密钥。', 'pk-help'));
    content.append(status);
    const life = new AbortController();
    let items = null, busy = false;

    function disable() {
      for (const control of section.querySelectorAll('button, input')) control.disabled = busy;
    }
    async function run(operation, message = '正在处理…') {
      if (busy || life.signal.aborted) return;
      busy = true;
      disable();
      status.textContent = message;
      try {
        const done = await operation();
        if (!life.signal.aborted) status.textContent = done || '';
      } catch (e) {
        if (!life.signal.aborted) status.textContent = errorText(e);
      } finally {
        busy = false;
        disable();
      }
    }
    function render() {
      list.replaceChildren();
      if (!items?.length) {
        if (items) list.append(el('li', '尚未添加', 'pk-help'));
        return;
      }
      for (const item of items) {
        const row = el('li', '', 'pk-row');
        const details = el('div', '', 'pk-details');
        const name = el('bdi', item.name, 'pk-name');
        details.append(name, el('p', `上次使用：${timeText(item.last_used_at)}`, 'pk-help'));
        const actions = el('div', '', 'pk-actions');
        actions.append(button('重命名', () => {
          const next = window.prompt('输入新的通行密钥名称（最多 64 个字符）：', item.name);
          if (next === null) return;
          void run(async () => {
            const {item: updated} = await api(`/${item.id}`, {method: 'PUT', data: {name: next}, signal: life.signal});
            items = items.map(row => row.id === item.id ? updated : row);
            render();
            return '名称已保存。';
          });
        }), button('撤销', () => {
          if (!window.confirm(`确认撤销「${item.name}」？撤销后此密钥不能再登录，不影响已登录会话；密码仍可使用。`)) return;
          void run(async () => {
            await api(`/${item.id}`, {method: 'DELETE', data: {confirm: true}, signal: life.signal});
            items = items.filter(row => row.id !== item.id);
            render();
            return '已撤销。可在设备的密码管理器内删除对应记录。';
          });
        }, 'danger'));
        row.append(details, actions);
        list.append(row);
      }
      disable();
    }
    async function load() {
      const answer = await api('', {signal: life.signal});
      items = answer.items;
      render();
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!supported) return;
      void run(async () => {
        const {item} = await perform(true, {name: input.value}, life.signal);
        input.value = '';
        items = [item, ...(items || [])];
        render();
        return '已添加通行密钥。';
      }, '请按浏览器提示创建并验证通行密钥。');
    });
    return {section, load: () => void run(load, '正在读取通行密钥…'), close: () => life.abort()};
  }

  // The main app replaces #view on every render. Reattach the same panel
  // during ordinary rerenders, and discard it on navigation or logout.
  let panel = null;
  function mount() {
    const onSettings = !app.hidden && document.querySelector('#sideNav [data-id="remind"][aria-current="page"]');
    if (!onSettings) {
      if (panel) {
        panel.close();
        panel.section.remove();
        panel = null;
      }
    } else if (!panel) {
      panel = management();
      view.append(panel.section);
      panel.load();
    } else if (!panel.section.isConnected) view.append(panel.section);
  }
  const observer = new MutationObserver(mount);
  observer.observe(view, {childList: true});
  observer.observe(app, {attributes: true, attributeFilter: ['hidden']});
  new MutationObserver(() => {
    if (login.hidden) {
      signingIn?.abort();
      if (supported) loginStatus.textContent = '';
    }
  }).observe(login, {attributes: true, attributeFilter: ['hidden']});
  mount();
})();
