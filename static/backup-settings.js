/* Automatic backup controls; mounts in 提醒与数据 without changing app.js. */
(() => {
  'use strict';
  const app = document.getElementById('app');
  const view = document.getElementById('view');
  let panel;

  async function request(data) {
    const options = {credentials: 'same-origin', mode: 'same-origin', cache: 'no-store', redirect: 'error'};
    if (data) Object.assign(options, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)});
    let response;
    try {
      response = await fetch('/api/backups', options);
    } catch {
      throw new Error(data ? '未收到保存确认，请刷新状态核对设置。' : '无法连接服务，请检查网络后重试。');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw new Error(result?.error || '无法读取自动备份设置。');
    return result;
  }

  function buildPanel() {
    const root = document.createElement('section');
    root.className = 'panel backup-panel';
    root.setAttribute('aria-labelledby', 'backupTitle');
    root.innerHTML = `<div class="panel-h"><h2 id="backupTitle">自动备份</h2></div>
      <div class="panel-b stack">
        <p class="hint">每天北京时间 03:00 存一份 JSON 到本站</p>
        <form class="backup-form">
          <label><input name="enabled" type="checkbox" disabled> 启用自动备份</label>
          <label>保留份数 <input name="retention" type="number" min="1" max="90" step="1" required disabled></label>
          <button type="submit" class="btn ghost sm" disabled>保存</button>
          <button type="button" class="btn quiet sm backup-refresh">刷新</button>
        </form>
        <p class="backup-status" role="status">正在读取备份状态…</p>
        <p class="err backup-error" role="alert" hidden></p>
        <ul class="backup-files" aria-label="可下载的备份" hidden></ul>
      </div>`;
    const form = root.querySelector('form');
    const {enabled, retention} = form.elements;
    const save = root.querySelector('[type="submit"]');
    const refresh = root.querySelector('.backup-refresh');
    const status = root.querySelector('.backup-status');
    const error = root.querySelector('.backup-error');
    const files = root.querySelector('.backup-files');
    let loaded = false;

    function show(result, updated) {
      enabled.checked = result.enabled === true;
      retention.value = result.retention;
      const time = value => value.replace('T', ' ').replace('+08:00', '');
      status.textContent = [
        updated ? '设置已保存。' : '',
        result.last_success ? `最近成功：${time(result.last_success)}（北京时间）。` : '尚未成功备份。',
        result.last_error ? `最近失败：${time(result.last_error.at)}（北京时间），${result.last_error.message}。` : '',
        result.storage_available === false ? '备份目录暂不可读。' : '',
      ].filter(Boolean).join(' ');
      files.replaceChildren();
      for (const file of result.files || []) {
        if (!/^renewal-desk-[0-9]{4}-[0-9]{2}-[0-9]{2}\.json$/.test(file.name)) continue;
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = `/api/backups/${file.name}`;
        link.className = 'btn ghost sm';
        link.download = file.name;
        link.textContent = file.date;
        const size = document.createElement('span');
        size.className = 'hint';
        size.textContent = `${Math.ceil(file.size / 1024)} KiB`;
        li.append(link, size);
        files.append(li);
      }
      files.hidden = !files.childElementCount;
      loaded = true;
    }

    async function load(data) {
      enabled.disabled = retention.disabled = save.disabled = refresh.disabled = true;
      error.hidden = true;
      try {
        const result = await request(data);
        if (panel === root) show(result, !!data);
      } catch (err) {
        if (panel === root) {
          if (!loaded) status.textContent = '备份状态未读取。';
          error.textContent = err.message || '无法读取备份状态，请重试。';
          error.hidden = false;
        }
      } finally {
        enabled.disabled = retention.disabled = save.disabled = !loaded;
        refresh.disabled = false;
      }
    }

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!save.disabled) void load({enabled: enabled.checked, retention: retention.valueAsNumber});
    });
    refresh.addEventListener('click', () => void load());
    return {root, load};
  }

  function mount() {
    if (app.hidden || view.querySelector(':scope > .vh h1')?.textContent !== '提醒与数据') {
      panel?.remove();
      panel = null;
      return;
    }
    if (panel?.isConnected) return;
    if (panel) {
      view.append(panel); // Preserve an in-progress form across app re-renders.
    } else {
      const {root, load} = buildPanel();
      panel = root;
      view.append(panel);
      void load();
    }
  }

  const observer = new MutationObserver(mount);
  observer.observe(view, {childList: true});
  observer.observe(app, {attributes: true, attributeFilter: ['hidden']});
  mount();
})();
