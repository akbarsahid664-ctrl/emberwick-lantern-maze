// Keyboard and mouse input, translated into game intents for main.js.
const KEY_DIRECTIONS = {
  ArrowUp: 'north',
  ArrowRight: 'east',
  ArrowDown: 'south',
  ArrowLeft: 'west',
  w: 'north',
  d: 'east',
  s: 'south',
  a: 'west',
  W: 'north',
  D: 'east',
  S: 'south',
  A: 'west',
};

export function attachKeyboard(handlers) {
  const held = new Set();

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const dir = KEY_DIRECTIONS[event.key];
    if (dir) {
      event.preventDefault();
      if (!held.has(dir)) {
        held.add(dir);
        handlers.onDirection(dir);
      }
      return;
    }
    switch (event.key.toLowerCase()) {
      case 'f':
        handlers.onFlare();
        break;
      case 'c':
        handlers.onChalk();
        break;
      case 'x':
        handlers.onShearsHint();
        break;
      case 'r':
        handlers.onRestart();
        break;
      case ' ':
      case 'enter':
        event.preventDefault();
        handlers.onConfirm();
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    const dir = KEY_DIRECTIONS[event.key];
    if (dir) held.delete(dir);
  });

  window.addEventListener('blur', () => held.clear());

  // Holding a direction keeps walking: main.js polls this each tick.
  return {
    heldDirection() {
      const dirs = [...held];
      return dirs.length ? dirs[dirs.length - 1] : null;
    },
  };
}

export function attachBoardMouse(canvas, handlers) {
  canvas.addEventListener('click', (event) => {
    handlers.onBoardClick(event.clientX, event.clientY);
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onBoardRightClick(event.clientX, event.clientY);
  });
}
