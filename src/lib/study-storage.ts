// 一份进度可能同时在多个标签页打开。保存前必须核对上次读取的版本，
// 因为后台标签页可能在收到 storage 事件前就从休眠状态恢复。
export function studyStorage(key: string, warn: (text: string) => void) {
  let snapshot: string | null = null;
  let stale = false;
  let available = true;
  function unavailable() {
    available = false;
    warn('目前无法保存学习进度。请保留本页，关闭或刷新会丢失未保存的答案。');
  }
  function check() {
    if (stale) return false;
    if (!available) return true;
    try {
      if (localStorage.getItem(key) === snapshot) return true;
    } catch {
      unavailable();
      return true;
    }
    stale = true;
    const dialog = document.createElement('dialog');
    dialog.dataset.stale = '';
    dialog.setAttribute('aria-labelledby', 'newer-progress');
    dialog.innerHTML = '<h2 id="newer-progress">另一页已更新进度</h2>' +
      '<p>为保护最新记录，本页已暂停写入。可以回到正在答题的页面，或在这里载入最新记录。模考计时仍会继续。</p>' +
      '<button class="button primary" type="button">载入最新记录</button>';
    dialog.addEventListener('cancel', event => event.preventDefault());
    dialog.querySelector('button')!.onclick = () => location.reload();
    document.body.append(dialog);
    dialog.showModal();
    return false;
  }
  try { snapshot = localStorage.getItem(key); } catch { unavailable(); }
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) check();
  });
  window.addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  return {
    read() {
      try { return JSON.parse(snapshot ?? '{}'); }
      catch {
        available = false;
        warn('旧记录无法读取，已保留原始数据。当前练习只保存在本页。');
        return {};
      }
    },
    current: check,
    save(state: unknown) {
      if (!check() || !available) return;
      const next = JSON.stringify(state);
      if (next === snapshot) return;
      try {
        localStorage.setItem(key, next);
        snapshot = next;
      } catch { unavailable(); }
    },
  };
}
