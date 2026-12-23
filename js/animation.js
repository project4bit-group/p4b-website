(() => {
  window.PortfolioProjectsReady.then((projectDefinitions) => {
  const world = document.querySelector('.world');
  const gallery = document.querySelector('.gallery');
  const canvas = document.querySelector('.wireframe');
  const ctx = canvas.getContext('2d');
  let imageBacking = '';
  let gridColor = '';
  const updateThemeColors = () => {
    const styles = getComputedStyle(document.documentElement);
    imageBacking = styles.getPropertyValue('--brand-avorio').trim() || '#F5F2EB';
    gridColor = getComputedStyle(document.body).color || '#0B1B40';
  };
  updateThemeColors();
  window.addEventListener('portfolio:theme-change', updateThemeColors);
  // Griglia fitta: ogni anteprima occupa 4 colonne x 2 righe e resta sulla calotta.
  const gridStep = .075;
  const longitudeStep = gridStep;
  const projectColumns = 4;
  const projectRows = 2;
  const gapCells = 2;
  const maxVisiblePerProject = 2;
  const firstLatitude = .72 - Math.floor(.72 / gridStep) * gridStep;
  const sphereWidthScale = 1.5;
  const sphereHeightScale = 1.87200234375;
  const domeDiameterScale = .95;
  const menuWidthScale = .5;
  let domeOutline = new Path2D();
  let outlineSize = '';
  let drag = null, suppressClickUntil = 0;
  let longitudeOffset = 0, latitudeOffset = 0, previousTime = null;
  let pendingWheelX = 0, pendingWheelY = 0;
  const wheelSensitivity = .0025;
  const wheelSmoothing = .09;
  const pressedKeys = new Set();
  const normalSpeed = .045;
  const keyboardBoost = 5;
  const reducedMotion = window.PortfolioSettings.reducedMotion;
  let width = 0, height = 0, pixelRatio = 1, headerHeight = 108;
  let domeProfile = null;
  
  const projectElements = projectDefinitions.map((project) => {
    const element = document.createElement('a');
    element.className = 'project';
    element.href = project.href;
    element.target = '_blank';
    element.rel = 'noreferrer';
    element.setAttribute('aria-label', project.label);
    const image = document.createElement('img');
    image.src = project.src;
    image.alt = project.alt;
    image.loading = 'eager';
    element.append(image);
    return element;
  });
  gallery.replaceChildren(...projectElements);

  const projects = [...gallery.children].map((element) => {
    const source = element.querySelector('img');
    const texture = document.createElement('canvas');
    texture.width = 640;
    texture.height = 360;
    const textureContext = texture.getContext('2d');
    const textureState = { ready: false };
    const prepareTexture = () => {
      if (!source.complete || !source.naturalWidth) return;
      const targetRatio = texture.width / texture.height;
      const sourceRatio = source.naturalWidth / source.naturalHeight;
      let sx = 0, sy = 0, sw = source.naturalWidth, sh = source.naturalHeight;
      if (sourceRatio > targetRatio) {
        sw = sh * targetRatio;
        sx = (source.naturalWidth - sw) / 2;
      } else {
        sh = sw / targetRatio;
        sy = (source.naturalHeight - sh) / 2;
      }
      textureContext.drawImage(source, sx, sy, sw, sh, 0, 0, texture.width, texture.height);
      textureState.ready = true;
    };
    if (source.complete) prepareTexture();
    else source.addEventListener('load', prepareTexture, { once: true });
    return {
      element,
      texture,
      textureState
    };
  });
  
  // Ogni anteprima occupa 4 × 2 celle, con 2 celle libere tra le anteprime.
  const cards = [];
  const longitudeStride = (projectColumns + gapCells) * longitudeStep;
  const latitudeStride = (projectRows + gapCells) * gridStep;
  const rowStagger = 3 * projectColumns * longitudeStep;
  const longitudePeriod = 14 * longitudeStride;
  const latitudePeriod = 12 * latitudeStride;
  const wrap = (value, start, period) => ((value - start) % period + period) % period + start;
  let projectIndex = 0;
  for (let row = 0; row < 12; row++) {
    const latitude = firstLatitude + gridStep + (row - 1) * latitudeStride;
    for (let column = -7; column < 7; column++) {
      const longitude = column * longitudeStride + row * rowStagger;
      const projectId = projectIndex++ % projects.length;
      const project = projects[projectId];
      const element = project.element.cloneNode(false);
      element.tabIndex = -1;
      cards.push({
        element,
        texture: project.texture,
        textureState: project.textureState,
        projectId,
        shown: false,
        baseLatitude: latitude,
        baseLongitude: longitude,
        latitude,
        longitude
      });
    }
  }
  gallery.replaceChildren(...cards.map(card => card.element));
  
  function resize() {
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    headerHeight = width <= 480 ? 118 : width <= 780 ? 130 : 108;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    domeProfile = makeDomeProfile();
    outlineSize = '';
  }
  
  function makeDomeProfile() {
    const radius = Math.min(Math.max(width * .62, height * .95), 1120) * .6232;
    const baseRadius = domeDiameterScale * radius * sphereWidthScale * 2.2 / Math.sqrt(2.55 ** 2 - 1);
    const originalHeight = domeDiameterScale * radius * sphereHeightScale * Math.sqrt(1 - 1 / 2.55 ** 2);
    const menuHeight = Math.min(Math.max(1, height - headerHeight), originalHeight * .999);
    const menuRatio = menuWidthScale * Math.sqrt(1 - (menuHeight / originalHeight) ** 2);
    const capHeight = menuHeight / Math.sqrt(1 - menuRatio ** 2);
    return { baseRadius, originalHeight, capHeight };
  }
  
  function taperDomeX(x, y, base) {
    const distance = Math.max(0, base - y);
    const { originalHeight, capHeight } = domeProfile;
    const originalRatio = Math.sqrt(Math.max(0, 1 - (distance / originalHeight) ** 2));
    const curvedRatio = Math.sqrt(Math.max(0, 1 - (distance / capHeight) ** 2));
    const scale = originalRatio > .0001 ? curvedRatio / originalRatio : 0;
    return width / 2 + (x - width / 2) * scale;
  }
  
  function pointOnDome(latitude, longitude, rotation, verticalShift = 0, applyTaper = true) {
    const radius = Math.min(Math.max(width * .62, height * .95), 1120) * .6232;
    const radial = Math.sin(latitude);
    const cosineLatitude = Math.cos(latitude);
    const angle = longitude + rotation;
    const x = radius * sphereWidthScale * radial * Math.sin(angle);
    // La camera è all'altezza dell'equatore, che resta orizzontale sullo schermo.
    const localY = -radius * sphereHeightScale * cosineLatitude;
    const z = radius * radial * Math.cos(angle);
    const focalLength = radius * 2.2;
    const cameraDistance = radius * 2.55;
    const scale = focalLength / (cameraDistance - z);
    // La normale indica quali punti della superficie sono rivolti verso la camera.
    const normalZ = radial * Math.cos(angle);
    const visible = 2.55 * normalZ >= 1;
    const base = headerHeight + verticalShift;
    const screenY = base + localY;
    const screenX = width / 2 + x * scale;
    return {
      x: applyTaper ? taperDomeX(screenX, screenY, base) : screenX,
      y: screenY,
      z,
      visible,
      scale
    };
  }
  
  function makeDomeOutline(verticalShift) {
    const path = new Path2D();
    const base = headerHeight + verticalShift;
    path.ellipse(width / 2, base, domeProfile.baseRadius, domeProfile.capHeight, 0, Math.PI, 2 * Math.PI);
    path.closePath();
    return path;
  }
  
  function drawTexturedTriangle(texture, sourcePoints, screenPoints, crop) {
    const [s0, s1, s2] = sourcePoints;
    const [p0, p1, p2] = screenPoints;
    const denominator = s0.x * (s1.y - s2.y) + s1.x * (s2.y - s0.y) + s2.x * (s0.y - s1.y);
    if (Math.abs(denominator) < .001) return;
    const a = (p0.x * (s1.y - s2.y) + p1.x * (s2.y - s0.y) + p2.x * (s0.y - s1.y)) / denominator;
    const c = (p0.x * (s2.x - s1.x) + p1.x * (s0.x - s2.x) + p2.x * (s1.x - s0.x)) / denominator;
    const e = (p0.x * (s1.x * s2.y - s2.x * s1.y) + p1.x * (s2.x * s0.y - s0.x * s2.y) + p2.x * (s0.x * s1.y - s1.x * s0.y)) / denominator;
    const b = (p0.y * (s1.y - s2.y) + p1.y * (s2.y - s0.y) + p2.y * (s0.y - s1.y)) / denominator;
    const d = (p0.y * (s2.x - s1.x) + p1.y * (s0.x - s2.x) + p2.y * (s1.x - s0.x)) / denominator;
    const f = (p0.y * (s1.x * s2.y - s2.x * s1.y) + p1.y * (s2.x * s0.y - s0.x * s2.y) + p2.y * (s0.x * s1.y - s1.x * s0.y)) / denominator;
  
    ctx.save();
    ctx.beginPath();
    // Una piccola sovrapposizione evita fessure di antialias tra i triangoli.
    const centerX = (p0.x + p1.x + p2.x) / 3;
    const centerY = (p0.y + p1.y + p2.y) / 3;
    for (const [index, point] of screenPoints.entries()) {
      const length = Math.hypot(point.x - centerX, point.y - centerY) || 1;
      const x = point.x + (point.x - centerX) / length * .8;
      const y = point.y + (point.y - centerY) / length * .8;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.clip();
    ctx.transform(a, b, c, d, e, f);
    ctx.drawImage(texture, 0, 0);
    ctx.restore();
  }
  
  function drawProjectTexture(card, rotation, verticalShift) {
    const triangles = [];
    const cells = [];
    if (!card.textureState.ready) return triangles;
    const { latitude, longitude } = card;
    const north = latitude - gridStep;
    const west = longitude - longitudeStep * 2;
    const sourceCellWidth = card.texture.width / 4;
    const sourceCellHeight = card.texture.height / 2;
  
    for (let row = 0; row < 2; row++) {
      for (let column = 0; column < 4; column++) {
        const lat0 = north + row * gridStep;
        const lat1 = lat0 + gridStep;
        const lon0 = west + column * longitudeStep;
        const lon1 = lon0 + longitudeStep;
        const topLeft = pointOnDome(lat0, lon0, rotation, verticalShift);
        const topRight = pointOnDome(lat0, lon1, rotation, verticalShift);
        const bottomRight = pointOnDome(lat1, lon1, rotation, verticalShift);
        const bottomLeft = pointOnDome(lat1, lon0, rotation, verticalShift);
        if ([topLeft, topRight, bottomRight, bottomLeft].some(point => !point.visible)) continue;
  
        const sx = column * sourceCellWidth;
        const sy = row * sourceCellHeight;
        const sx1 = sx + sourceCellWidth;
        const sy1 = sy + sourceCellHeight;
        const crop = { x: sx, y: sy, width: sourceCellWidth, height: sourceCellHeight };
        triangles.push([topLeft, topRight, bottomRight], [topLeft, bottomRight, bottomLeft]);
        cells.push({ sx, sy, sx1, sy1, topLeft, topRight, bottomRight, bottomLeft, crop });
      }
    }

    // Copre la griglia anche nelle parti trasparenti dei PNG e lungo le giunzioni.
    ctx.save();
    ctx.beginPath();
    for (const cell of cells) {
      ctx.moveTo(cell.topLeft.x, cell.topLeft.y);
      ctx.lineTo(cell.topRight.x, cell.topRight.y);
      ctx.lineTo(cell.bottomRight.x, cell.bottomRight.y);
      ctx.lineTo(cell.bottomLeft.x, cell.bottomLeft.y);
      ctx.closePath();
    }
    ctx.fillStyle = imageBacking;
    ctx.strokeStyle = imageBacking;
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    for (const { sx, sy, sx1, sy1, topLeft, topRight, bottomRight, bottomLeft, crop } of cells) {
      drawTexturedTriangle(card.texture,
        [{ x: sx, y: sy }, { x: sx1, y: sy }, { x: sx1, y: sy1 }],
        [topLeft, topRight, bottomRight], crop);
      drawTexturedTriangle(card.texture,
        [{ x: sx, y: sy }, { x: sx1, y: sy1 }, { x: sx, y: sy1 }],
        [topLeft, bottomRight, bottomLeft], crop);
    }
  
    return triangles;
  }
  
  function drawCurve(points) {
    ctx.beginPath();
    let drawing = false;
    for (const point of points) {
      if (point && point.visible) {
        if (!drawing) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
        drawing = true;
      } else {
        drawing = false;
      }
    }
    ctx.stroke();
  }
  
  function drawDome(longitudeOffset, verticalShift, latitudeOffset) {
    ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = .1;
    ctx.strokeStyle = gridColor;
    // Le righe proseguono oltre l'equatore fino al polo inferiore.
    const firstVisibleLatitude = wrap(firstLatitude + latitudeOffset, 0, gridStep);
    for (let latitude = firstVisibleLatitude; latitude < Math.PI; latitude += gridStep) {
      const points = [];
      for (let longitude = -Math.PI; longitude <= Math.PI + .02; longitude += .04) {
        points.push(pointOnDome(latitude, longitude, 0, verticalShift));
      }
      drawCurve(points);
    }
    const longitudePhase = wrap(longitudeOffset, 0, longitudeStep);
    const firstLongitudeIndex = Math.ceil((-Math.PI - longitudePhase) / longitudeStep);
    const lastLongitudeIndex = Math.floor((Math.PI - longitudePhase) / longitudeStep);
    for (let index = firstLongitudeIndex; index <= lastLongitudeIndex; index++) {
      const longitude = index * longitudeStep + longitudePhase;
      const points = [];
      for (let latitude = 0; latitude <= Math.PI; latitude += .025) {
        points.push(pointOnDome(latitude, longitude, 0, verticalShift));
      }
      drawCurve(points);
    }
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = gridColor;
    drawCurve(Array.from({ length: 150 }, (_, index) => {
      const longitude = -Math.PI + index / 149 * Math.PI * 2;
      return pointOnDome(Math.PI / 2, longitude, 0, verticalShift);
    }));
  }
  
  world.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY,
      x: event.clientX, y: event.clientY, active: false };
  });
  window.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return;
      drag.active = true;
      pendingWheelX = 0;
      pendingWheelY = 0;
      world.classList.add('is-dragging');
      world.setPointerCapture(event.pointerId);
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    longitudeOffset = wrap(longitudeOffset + dx / Math.max(1, width) * 2.4, 0, longitudePeriod);
    latitudeOffset = wrap(latitudeOffset + dy / Math.max(1, height - headerHeight) * 1.6, 0, latitudePeriod);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  function finishDrag(event) {
    if (!drag || (event && event.pointerId !== drag.id)) return;
    const { id, active } = drag;
    drag = null;
    world.classList.remove('is-dragging');
    if (active) {
      suppressClickUntil = performance.now() + 300;
      if (world.hasPointerCapture(id)) world.releasePointerCapture(id);
    }
  }
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', finishDrag);
  world.addEventListener('lostpointercapture', finishDrag);
  world.addEventListener('dragstart', (event) => event.preventDefault());
  world.addEventListener('click', (event) => {
    if (event.detail && performance.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  gallery.addEventListener('click', (event) => {
    if (event.detail === 0) return;
    if (!ctx.isPointInPath(domeOutline, event.clientX * pixelRatio, event.clientY * pixelRatio)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  window.addEventListener('wheel', (event) => {
    // Lascia al browser lo zoom con Ctrl + rotella o pinch.
    if (event.ctrlKey) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
    let dx = event.deltaX * unit;
    let dy = event.deltaY * unit;
    if (event.shiftKey && Math.abs(dx) < 1) { dx = dy; dy = 0; }
    if (!dx && !dy) return;
    if (reducedMotion.matches) {
      longitudeOffset = wrap(longitudeOffset + dx * wheelSensitivity, 0, longitudePeriod);
      latitudeOffset = wrap(latitudeOffset + dy * wheelSensitivity, 0, latitudePeriod);
      return;
    }
    pendingWheelX += dx * wheelSensitivity;
    pendingWheelY += dy * wheelSensitivity;
    const distance = Math.hypot(pendingWheelX, pendingWheelY);
    if (distance > 1.5) {
      pendingWheelX *= 1.5 / distance;
      pendingWheelY *= 1.5 / distance;
    }
  }, { passive: false, capture: true });
  
  const arrowKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  window.addEventListener('keydown', (event) => {
    if (!arrowKeys.has(event.key) || event.altKey || event.ctrlKey || event.metaKey ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable) return;
    event.preventDefault();
    pressedKeys.add(event.key);
  });
  window.addEventListener('keyup', (event) => pressedKeys.delete(event.key));
  window.addEventListener('blur', () => {
    pressedKeys.clear();
    finishDrag();
    pendingWheelX = 0;
    pendingWheelY = 0;
    previousTime = null;
  });
  
  function advanceSurface(time) {
    const dt = previousTime === null ? 0 : Math.min(.05, (time - previousTime) / 1000);
    previousTime = time;
    if (drag && drag.active) return;
    let dx = 0, dy = reducedMotion.matches ? 0 : 1;
    if (pressedKeys.size) {
      dx = Number(pressedKeys.has('ArrowRight')) - Number(pressedKeys.has('ArrowLeft'));
      dy = Number(pressedKeys.has('ArrowDown')) - Number(pressedKeys.has('ArrowUp'));
      const length = Math.hypot(dx, dy);
      if (length) { dx = dx / length * keyboardBoost; dy = dy / length * keyboardBoost; }
      else { dx = 0; dy = 1; }
    }
    // Applica la distanza della rotella anche per un singolo scatto.
    const wheelShare = 1 - Math.exp(-dt / wheelSmoothing);
    const stepX = pendingWheelX * wheelShare;
    const stepY = pendingWheelY * wheelShare;
    pendingWheelX -= stepX;
    pendingWheelY -= stepY;
    longitudeOffset = wrap(longitudeOffset + dx * normalSpeed * dt + stepX, 0, longitudePeriod);
    latitudeOffset = wrap(latitudeOffset + dy * normalSpeed * dt + stepY, 0, latitudePeriod);
  }
  window.addEventListener('resize', resize, { passive: true });
  resize();
  
  function animate(time) {
    advanceSurface(time);
    // L'equatore coincide con il bordo inferiore della finestra.
    const baseY = height;
    const verticalShift = baseY - headerHeight;
    ctx.clearRect(0, 0, width, height);
    const currentOutlineSize = `${width}:${height}:${headerHeight}`;
    if (currentOutlineSize !== outlineSize) {
      domeOutline = makeDomeOutline(verticalShift);
      const center = width / 2;
      const rx = domeProfile.baseRadius;
      const ry = domeProfile.capHeight;
      gallery.style.clipPath = 'path("M ' + (center - rx) + ' ' + baseY +
        ' A ' + rx + ' ' + ry + ' 0 0 1 ' + (center + rx) + ' ' + baseY + ' Z")';
      outlineSize = currentOutlineSize;
    }
    ctx.save();
    ctx.clip(domeOutline);
    drawDome(longitudeOffset, verticalShift, latitudeOffset);
    const candidates = [];
    for (const card of cards) {
      card.latitude = wrap(card.baseLatitude + latitudeOffset, -latitudeStride, latitudePeriod);
      card.longitude = wrap(card.baseLongitude + longitudeOffset, -7 * longitudeStride, longitudePeriod);
      const point = pointOnDome(card.latitude, card.longitude, 0, verticalShift);
      const inView = point.visible && point.x >= 0 && point.x <= width &&
        point.y >= headerHeight && point.y <= height &&
        ctx.isPointInPath(domeOutline, point.x * pixelRatio, point.y * pixelRatio);
      if (inView) {
        card.projected = point;
        candidates.push(card);
      }
    }
    // Conserva prima le anteprime già visibili per ridurre i cambi durante il movimento.
    candidates.sort((a, b) => Number(b.shown) - Number(a.shown) ||
      Math.abs(a.projected.x - width / 2) - Math.abs(b.projected.x - width / 2));
    const counts = new Map();
    const visibleCards = [];
    const selected = new Set();
    for (const card of candidates) {
      const count = counts.get(card.projectId) || 0;
      if (count >= maxVisiblePerProject) continue;
      counts.set(card.projectId, count + 1);
      selected.add(card);
      visibleCards.push(card);
      card.hitTriangles = drawProjectTexture(card, 0, verticalShift);
    }
    for (const card of cards) {
      card.shown = selected.has(card);
      card.element.style.visibility = card.shown ? 'visible' : 'hidden';
      card.element.style.pointerEvents = card.shown ? 'auto' : 'none';
      card.element.tabIndex = card.shown ? 0 : -1;
    }
    ctx.restore();
  
    for (const card of visibleCards) {
      const { projected: point, hitTriangles } = card;
      if (!hitTriangles.length) {
        card.element.style.visibility = 'hidden';
        card.element.style.pointerEvents = 'none';
        card.element.tabIndex = -1;
        continue;
      }
      const points = hitTriangles.flat();
      const left = Math.min(...points.map(p => p.x));
      const top = Math.min(...points.map(p => p.y));
      const right = Math.max(...points.map(p => p.x));
      const bottom = Math.max(...points.map(p => p.y));
      const hitPath = hitTriangles.map(triangle => {
        const coordinates = triangle.map(p => (p.x - left).toFixed(2) + ' ' + (p.y - top).toFixed(2));
        return 'M ' + coordinates.join(' L ') + ' Z';
      }).join(' ');
      card.element.style.left = left + 'px';
      card.element.style.top = top + 'px';
      card.element.style.width = (right - left) + 'px';
      card.element.style.height = (bottom - top) + 'px';
      card.element.style.transform = 'none';
      card.element.style.clipPath = 'path("' + hitPath + '")';
      card.element.style.zIndex = String(Math.round(point.z + 1200));
      card.element.style.pointerEvents = 'auto';
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
  });
})();
