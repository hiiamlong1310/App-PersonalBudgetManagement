// Áp dụng theme + ngôn ngữ đã lưu TRƯỚC khi trang hiện ra (tránh nháy màu). Khoá khớp với lib/prefs.ts.
(function () {
  try {
    var d = document.documentElement;
    var t = localStorage.getItem('pref.theme');
    var l = localStorage.getItem('pref.lang');
    d.setAttribute('data-theme', t === 'purple' ? 'purple' : 'light');
    if (l === 'en' || l === 'ko') d.setAttribute('lang', l);
    else if (l === 'zh') d.setAttribute('lang', 'zh-CN');
    if (t === 'purple') {
      var m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', '#f4f0fb');
    }
  } catch (e) { /* bỏ qua: dùng mặc định */ }
})();
