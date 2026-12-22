/* Помечает документ как JS-совместимый до первой отрисовки.
   Вынесено во внешний файл, чтобы работала строгая CSP без 'unsafe-inline'. */
document.documentElement.classList.add('js');
