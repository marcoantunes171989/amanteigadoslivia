/* Bloqueia qualquer zoom do cliente: pinça, toque duplo, Ctrl + roda do mouse e atalhos
   Ctrl/Cmd com +, - e 0. O meta viewport (user-scalable=no) e o font-size >= 16px dos
   campos (typography.css) cobrem o restante. Carregue em todas as páginas. */
(function () {
  'use strict';

  function block(event) {
    if (event.cancelable) event.preventDefault();
  }

  // iOS Safari ignora user-scalable=no: bloqueia os gestos de pinça.
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (name) {
    document.addEventListener(name, block, { passive: false });
  });

  // Pinça com 2+ dedos em qualquer navegador de toque.
  document.addEventListener('touchmove', function (event) {
    if (event.touches && event.touches.length > 1) block(event);
  }, { passive: false });

  // Toque duplo rápido (dar zoom em um ponto).
  var lastTouchEnd = 0;
  document.addEventListener('touchend', function (event) {
    var now = Date.now();
    if (now - lastTouchEnd <= 300) block(event);
    lastTouchEnd = now;
  }, { passive: false });

  // Ctrl + roda do mouse e touchpad (pinça no desktop).
  window.addEventListener('wheel', function (event) {
    if (event.ctrlKey) block(event);
  }, { passive: false });

  // Atalhos de zoom do navegador: Ctrl/Cmd + (+, -, =, 0).
  window.addEventListener('keydown', function (event) {
    if (!(event.ctrlKey || event.metaKey)) return;
    if (['+', '-', '=', '_', '0'].indexOf(event.key) !== -1) block(event);
  });

  document.documentElement.classList.add('no-zoom-mobile');
})();
