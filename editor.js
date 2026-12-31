'use strict';

const get = id => document.getElementById(id);

if (/\bInstagram\b/i.test(navigator.userAgent)) {
  const dialog = get('instagram-browser-dialog');
  get('continue-instagram').onclick = () => dialog.close();
  dialog.showModal();
}
const durationInput = get('duration');
const exportSizeInput = get('export-size');
const minimumDurationAtCapacity = Math.round(8000 * (50 - 1) / (15 - 1));
const exportHeightRatio = 3 / 4;
const minimumPhotos = 2;
const maximumPhotos = 50;
const photos = [];
let photoCount = minimumPhotos;
const transitionDurations = [1215, 1350];
const originalBoundaries = [0];
for (let i = 0; i < maximumPhotos - 1; i++) {
  originalBoundaries.push(originalBoundaries[i] + transitionDurations[i % transitionDurations.length]);
}
let transitionBoundaries = originalBoundaries;
let duration = originalBoundaries[photoCount - 1];
const preview = get('preview');
const ctx = preview.getContext('2d');
const palette = ['#ff6b4a', '#f5c76b', '#7be0b8', '#9d8df1', '#ff9e7d'];
const insetScale = .12;
const transitionSteps = 12;
const positionNudgeStrength = .95;
// Nested insets shrink by 0.12 each step; beyond 6 levels they are sub-pixel.
const maxVisibleInsetDepth = 6;
// Small camera offsets, repeated deterministically in preview and export.
const cameraNudges = [
  [.030, 0, 0], [0, .009, -.005], [-.026, -.004, .007], [0, 0, 0],
  [.017, -.008, -.006], [0, .005, .009], [-.018, 0, -.004]
];
const defaultPositions = [
  [.21, .51], [.64, .67], [.34, .31], [.67, .65], [.67, .28],
  [.35, .72], [.72, .48], [.25, .58], [.49, .71], [.50, .50],
  [.46, .25], [.73, .64], [.29, .44], [.58, .33], [.50, .50],
  [.18, .36], [.78, .24], [.41, .60], [.62, .41], [.23, .74],
  [.70, .77], [.54, .19], [.31, .18], [.80, .54], [.44, .82],
  [.27, .46], [.75, .37], [.57, .56], [.38, .68], [.66, .20],
  [.20, .66], [.56, .78], [.82, .69], [.30, .27], [.47, .42],
  [.69, .52], [.24, .80], [.60, .28], [.36, .52], [.79, .44],
  [.53, .70], [.28, .62], [.72, .60], [.43, .21], [.63, .75],
  [.22, .29], [.58, .45], [.34, .77], [.76, .32], [.50, .50]
].map(([x, y]) => ({ x, y }));
const positions = [];
const positionInputs = { x: get('position-x'), y: get('position-y') };
const orderNumber = get('order-number');
const moveToButton = get('move-to');
const slots = get('slots');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
let selected = -1;
let time = 0;
let playback = 0;
let busy = false;
let cancelExport = false;
let exportURL;
let insetDrag;
let draggedIndex = -1;

function photoLayer(context, index, width, height) {
  const image = photos[index]?.image;
  if (image) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    context.save();
    context.beginPath();
    context.rect(0, 0, width, height);
    context.clip();
    context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    context.restore();
    return;
  }
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, palette[index % palette.length]);
  gradient.addColorStop(1, '#ede7dc');
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#17121a';
  context.font = Math.round(width * .075) + 'px PTMono, monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('Photo ' + (index + 1), width / 2, height / 2);
}

function render(context, width, height, elapsed) {
  const index = transitionBoundaries.findIndex((boundary, i) => i > 0 && i < photoCount && elapsed < boundary);
  const nextPhoto = index === -1 ? photoCount - 1 : index;
  const start = transitionBoundaries[nextPhoto - 1];
  const transitionElapsed = elapsed - start;
  const transitionDuration = transitionBoundaries[nextPhoto] - start;
  const step = Math.min(transitionSteps, Math.floor(transitionElapsed * transitionSteps / transitionDuration));
  const progress = step / transitionSteps;
  const eased = progress * progress * (3 - 2 * progress);
  const [scaleNudge, xNudge, yNudge] = step > 0 && step < transitionSteps
    ? cameraNudges[(step + (nextPhoto - 1) * 3 - 1) % cameraNudges.length]
    : [0, 0, 0];
  const zoom = Math.max(1, insetScale ** (eased - 1) * (1 + scaleNudge));
  const anchor = positions[nextPhoto - 1] ?? defaultPositions[nextPhoto - 1] ?? defaultPositions[0];
  const margin = zoom - 1;
  const cameraX = Math.max(-margin, Math.min(0, -margin * anchor.x + xNudge * positionNudgeStrength));
  const cameraY = Math.max(-margin, Math.min(0, -margin * anchor.y + yNudge * positionNudgeStrength));

  // At the cut, the previous composition fills the canvas exactly.
  context.save();
  context.translate(width * cameraX, height * cameraY);
  context.scale(zoom, zoom);
  photoLayer(context, nextPhoto, width, height);
  const firstVisible = Math.max(0, nextPhoto - maxVisibleInsetDepth);
  for (let previous = nextPhoto - 1; previous >= firstVisible; previous--) {
    const { x, y } = positions[previous] ?? defaultPositions[previous] ?? defaultPositions[0];
    context.translate(width * (1 - insetScale) * x, height * (1 - insetScale) * y);
    context.scale(insetScale, insetScale);
    photoLayer(context, previous, width, height);
  }
  context.restore();
}

function canPosition() {
  return selected >= 0 && selected < photos.length - 1;
}

function positionTime() {
  return transitionBoundaries[selected + 1];
}

function insetBounds() {
  const { x, y } = positions[selected];
  return {
    x: x * (1 - insetScale) * preview.width,
    y: y * (1 - insetScale) * preview.height,
    width: insetScale * preview.width,
    height: insetScale * preview.height
  };
}

function refresh() {
  const editing = !busy && !playback && canPosition() && time === positionTime();
  render(ctx, preview.width, preview.height, time);
  preview.classList.toggle('positioning', editing);
  if (editing) {
    const { x, y, width, height } = insetBounds();
    ctx.save();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ff6b4a';
    ctx.setLineDash([9, 6]);
    ctx.strokeRect(x + 2, y + 2, width - 4, height - 4);
    ctx.restore();
  }
  get('seek').value = time;
  get('clock').textContent = (time / 1000).toFixed(1) + ' / ' + (duration / 1000).toFixed(1) + ' s';
}

function pause() {
  cancelAnimationFrame(playback);
  playback = 0;
  get('play').textContent = 'Play';
}

function play() {
  if (time >= duration) time = 0;
  const start = performance.now() - time;
  get('play').textContent = 'Pause';
  function step(now) {
    time = Math.max(0, Math.min(duration, now - start));
    refresh();
    if (time < duration) playback = requestAnimationFrame(step);
    else pause();
  }
  playback = requestAnimationFrame(step);
}

function updateControls() {
  const playable = photos.length >= minimumPhotos;
  get('export').disabled = get('play').disabled = get('seek').disabled = busy || !playable;
  durationInput.disabled = exportSizeInput.disabled = busy || !playable;
  get('upload').disabled = busy || photos.length >= maximumPhotos;
  get('clear-all').disabled = busy || photos.length === 0;
  get('earlier').disabled = busy || selected < 1 || !photos[selected];
  get('later').disabled = busy || selected < 0 || selected >= photos.length - 1 || !photos[selected];
  get('change').disabled = get('remove').disabled = busy || selected < 0;
  const canReorder = !busy && selected >= 0 && photos.length >= minimumPhotos;
  orderNumber.disabled = moveToButton.disabled = !canReorder;
  orderNumber.max = photos.length;
  if (document.activeElement !== orderNumber) orderNumber.value = selected >= 0 ? selected + 1 : '';
  for (const [axis, input] of Object.entries(positionInputs)) {
    input.disabled = busy || !canPosition();
    if (canPosition()) input.value = Math.round(positions[selected][axis] * 100);
  }
  get('upload-hint').hidden = busy || photos.length > 0;
  get('duration-hint').hidden = busy || !playable;
  const positionHint = get('position-hint');
  positionHint.hidden = busy || !playable || selected === photos.length - 1;
  positionHint.textContent = canPosition()
    ? 'Drag the small photo to place it'
    : 'Select a photo to change where it lands';
  for (const [index, item] of [...slots.children].entries()) {
    item.firstChild.disabled = busy || !photos[index];
    item.firstChild.setAttribute('aria-pressed', String(index === selected));
    item.draggable = !busy && !!photos[index];
  }
}

function renderSlots() {
  slots.replaceChildren(...Array.from({ length: photoCount }, (_, index) => {
    const photo = photos[index];
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'slot';
    button.setAttribute('aria-label', 'Select photo ' + (index + 1));
    if (photo) {
      const thumbnail = document.createElement('img');
      thumbnail.src = photo.url;
      thumbnail.alt = '';
      button.append(thumbnail);
    }
    const label = document.createElement('span');
    label.textContent = index + 1;
    button.append(label);
    button.onclick = () => {
      selected = index;
      pause();
      time = canPosition() ? positionTime() : duration;
      refresh();
      updateControls();
    };
    item.append(button);
    if (photo) {
      item.addEventListener('dragstart', event => {
        if (busy) return event.preventDefault();
        draggedIndex = index;
        item.classList.add('dragging');
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
      });
      item.addEventListener('dragend', () => {
        draggedIndex = -1;
        item.classList.remove('dragging');
        for (const child of slots.children) child.classList.remove('drop-target');
      });
      item.addEventListener('dragover', event => {
        if (draggedIndex < 0 || draggedIndex === index) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        item.classList.add('drop-target');
      });
      item.addEventListener('dragleave', () => item.classList.remove('drop-target'));
      item.addEventListener('drop', event => {
        event.preventDefault();
        item.classList.remove('drop-target');
        if (draggedIndex < 0 || draggedIndex === index) return;
        const [movedPhoto] = photos.splice(draggedIndex, 1);
        const [movedPosition] = positions.splice(draggedIndex, 1);
        photos.splice(index, 0, movedPhoto);
        positions.splice(index, 0, movedPosition);
        selected = index;
        draggedIndex = -1;
        pause();
        time = canPosition() ? positionTime() : duration;
        updatePhotoSequence();
        slots.children[selected]?.firstChild.focus();
      });
    }
    return item;
  }));
  updateControls();
}

async function decodePhoto(file) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return { url, image };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

// Decode one large HEIC at a time so a batch does not create multiple conversion canvases.
let heicQueue = Promise.resolve();

async function load(file) {
  const nativePhoto = await decodePhoto(file);
  if (nativePhoto) return nativePhoto;
  if (!/\.hei[cf]$/i.test(file.name ?? '') && !/^image\/hei[cf](?:-sequence)?$/i.test(file.type)) return null;

  const result = heicQueue.then(async () => {
    const { heicTo } = await import('./vendor/heic-to-1.6.7.js');
    const converted = await heicTo({ blob: file, type: 'image/jpeg', quality: .94 });
    return decodePhoto(converted);
  }).catch(() => null);
  heicQueue = result;
  return result;
}

function updatePhotoSequence() {
  photoCount = Math.max(minimumPhotos, photos.length);
  refreshTimeline();
  time = selected < 0 ? 0 : canPosition() ? positionTime() : duration;
  renderSlots();
  refresh();
}

function photoStatus() {
  const count = photos.length;
  get('photo-count').textContent = count + ' / ' + maximumPhotos + ' photos loaded';
  return count + ' / ' + maximumPhotos + ' photos loaded.' +
    (count < minimumPhotos ? ' Add at least 2 photos to make a video.' : '');
}

async function importPhotos(event, replaceIndex) {
  const chosen = [...event.target.files];
  event.target.value = '';
  if (busy || !chosen.length) return;
  const isReplacement = replaceIndex >= 0;
  const files = chosen.slice(0, isReplacement ? 1 : maximumPhotos - photos.length);
  if (!files.length) return;
  pause();
  busy = true;
  updateControls();
  get('status').textContent = 'Loading photos…';
  const results = await Promise.all(files.map(load));
  const valid = results.filter(Boolean);
  if (isReplacement && valid.length) {
    URL.revokeObjectURL(photos[replaceIndex].url);
    photos[replaceIndex] = valid[0];
  } else if (!isReplacement && valid.length) {
    for (const photo of valid) {
      positions.push({ ...defaultPositions[photos.length % defaultPositions.length] });
      photos.push(photo);
    }
    selected = -1;
  }
  busy = false;
  get('status').textContent = photoStatus() +
    (valid.length < files.length ? ' Some files could not be opened.' : '') +
    (chosen.length > files.length ? ' Extra files were skipped.' : '');
  updatePhotoSequence();
  if (!isReplacement && valid.length && photos.length >= minimumPhotos && !motion.matches) play();
}

get('remove').onclick = () => {
  pause();
  const [photo] = photos.splice(selected, 1);
  URL.revokeObjectURL(photo.url);
  positions.splice(selected, 1);
  selected = Math.min(selected, photos.length - 1);
  get('status').textContent = photoStatus();
  updatePhotoSequence();
  if (selected >= 0) slots.children[selected].firstChild.focus();
  else get('upload').focus();
};

get('clear-all').onclick = () => {
  if (busy || !photos.length) return;
  pause();
  for (const photo of photos) URL.revokeObjectURL(photo.url);
  photos.length = 0;
  positions.length = 0;
  selected = -1;
  time = 0;
  get('status').textContent = photoStatus();
  updatePhotoSequence();
  get('upload').focus();
};

function move(direction) {
  const destination = selected + direction;
  [photos[selected], photos[destination]] = [photos[destination], photos[selected]];
  [positions[selected], positions[destination]] = [positions[destination], positions[selected]];
  selected = destination;
  time = canPosition() ? positionTime() : duration;
  pause();
  refresh();
  renderSlots();
  slots.children[selected].firstChild.focus();
}

function moveToNumber() {
  if (busy || selected < 0 || photos.length < minimumPhotos) return;
  const raw = orderNumber.value.trim();
  const target = /^\d+$/.test(raw) ? Number(raw) - 1 : NaN;
  if (!Number.isInteger(target) || target < 0 || target >= photos.length) {
    orderNumber.value = selected + 1;
    get('status').textContent = 'Enter a photo number from 1 to ' + photos.length + '.';
    return;
  }
  if (target === selected) {
    orderNumber.value = selected + 1;
    return;
  }
  const [photo] = photos.splice(selected, 1);
  const [position] = positions.splice(selected, 1);
  photos.splice(target, 0, photo);
  positions.splice(target, 0, position);
  selected = target;
  pause();
  time = canPosition() ? positionTime() : duration;
  updatePhotoSequence();
  slots.children[selected]?.firstChild.focus();
}

get('files').onchange = event => importPhotos(event, -1);
get('replace').onchange = event => { if (selected >= 0) void importPhotos(event, selected); };
get('upload').onclick = () => get('files').click();
get('upload').addEventListener('dragover', event => {
  if (busy || photos.length >= maximumPhotos) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  get('upload').classList.add('drag-over');
});
get('upload').addEventListener('dragleave', () => get('upload').classList.remove('drag-over'));
get('upload').addEventListener('drop', event => {
  get('upload').classList.remove('drag-over');
  if (busy || !event.dataTransfer?.files?.length) return;
  event.preventDefault();
  void importPhotos({ target: event.dataTransfer, files: event.dataTransfer.files, value: '' }, -1);
});
get('change').onclick = () => get('replace').click();
get('earlier').onclick = () => move(-1);
get('later').onclick = () => move(1);
moveToButton.onclick = moveToNumber;
orderNumber.onchange = moveToNumber;
orderNumber.onkeydown = event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    moveToNumber();
  }
};
get('play').onclick = () => playback ? pause() : play();
get('seek').oninput = event => {
  pause();
  time = Number(event.target.value);
  refresh();
};

for (const [axis, input] of Object.entries(positionInputs)) {
  input.oninput = () => {
    pause();
    positions[selected][axis] = Number(input.value) / 100;
    time = positionTime();
    refresh();
  };
}

function canvasPoint(event) {
  const rect = preview.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * preview.width / rect.width,
    y: (event.clientY - rect.top) * preview.height / rect.height
  };
}

preview.onpointerdown = event => {
  if (!preview.classList.contains('positioning') || event.button !== 0 || insetDrag) return;
  const point = canvasPoint(event);
  const bounds = insetBounds();
  const x = point.x - bounds.x;
  const y = point.y - bounds.y;
  if (x < 0 || y < 0 || x > bounds.width || y > bounds.height) return;
  insetDrag = { x, y, id: event.pointerId, slot: selected };
  preview.setPointerCapture(event.pointerId);
};

preview.onpointermove = event => {
  if (insetDrag?.id !== event.pointerId || insetDrag.slot !== selected ||
      !preview.classList.contains('positioning')) return;
  const point = canvasPoint(event);
  const { width, height } = insetBounds();
  positions[selected].x = Math.min(1, Math.max(0, (point.x - insetDrag.x) / (preview.width - width)));
  positions[selected].y = Math.min(1, Math.max(0, (point.y - insetDrag.y) / (preview.height - height)));
  updateControls();
  refresh();
};

preview.onlostpointercapture = () => { insetDrag = undefined; };

function exportFps() {
  // Long 50-photo timelines use a lower sample rate to keep frame memory manageable.
  return duration > 40000 ? 12 : duration > 22000 ? 16 : 24;
}

async function exportMovie() {
  pause();
  busy = true;
  cancelExport = false;
  updateControls();
  refresh();
  const status = get('status');
  const exportWidth = Number(exportSizeInput.value);
  const exportHeight = Math.round(exportWidth * exportHeightRatio);
  const canvas = document.createElement('canvas');
  canvas.width = exportWidth;
  canvas.height = exportHeight;
  const context = canvas.getContext('2d', { alpha: false });
  const fps = exportFps();
  const frameCount = Math.max(2, Math.round(duration * fps / 1000));
  const frames = [];
  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.textContent = 'Cancel';
  cancelButton.onclick = () => { cancelExport = true; };
  const setProgress = percent => status.replaceChildren('Exporting MOV… ' + percent + '%', cancelButton);
  if (exportURL) URL.revokeObjectURL(exportURL);
  setProgress(0);
  try {
    for (let index = 0; index < frameCount; index++) {
      if (cancelExport) {
        status.textContent = 'Export cancelled.';
        return;
      }
      const elapsed = duration * (index / (frameCount - 1));
      render(context, canvas.width, canvas.height, elapsed);
      const frame = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .84));
      if (!frame) throw new Error('JPEG encoding failed');
      frames.push(frame);
      if (index % 8 === 0) setProgress(Math.floor((index + 1) * 100 / frameCount));
      if (index % 4 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    const file = createQuickTimeMovie(frames, canvas.width, canvas.height, fps);
    exportURL = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = exportURL;
    link.download = 'mrvicks-photo-recap-' + exportWidth + 'x' + exportHeight + '.mov';
    link.textContent = 'Save MOV';
    status.replaceChildren('Ready: ' + (file.size / 1048576).toFixed(1) + ' MB · ', link);
    link.click();
  } catch {
    status.textContent = 'Export failed. Try again with this tab open, or use Compact export size.';
  } finally {
    busy = false;
    updateControls();
  }
}

get('export').onclick = () => { void exportMovie(); };

function refreshTimeline() {
  const exportWidth = Number(exportSizeInput.value);
  const exportHeight = Math.round(exportWidth * exportHeightRatio);
  const maximumDuration = originalBoundaries[photoCount - 1];
  // Keep the same minimum per-transition pacing (~571 ms) at every capacity.
  const proportional = minimumDurationAtCapacity * (photoCount - 1) / (maximumPhotos - 1);
  const minimumDuration = Math.max(1000, Math.ceil(proportional / 100) * 100);
  duration = Math.round(minimumDuration + (maximumDuration - minimumDuration) * Number(durationInput.value) / 100);
  const scale = duration / maximumDuration;
  transitionBoundaries = originalBoundaries.slice(0, photoCount).map(boundary => boundary * scale);
  transitionBoundaries[photoCount - 1] = duration;
  const seconds = (duration / 1000).toFixed(1);
  durationInput.setAttribute('aria-valuetext', seconds + ' seconds');
  get('duration-value').textContent = seconds + ' s';
  get('duration-minimum').textContent = (minimumDuration / 1000).toFixed(1) + ' s';
  get('duration-maximum').textContent = (maximumDuration / 1000).toFixed(1) + ' s';
  get('seek').max = duration;
  get('video-specs').textContent = '4:3 · ' + exportWidth + ' × ' + exportHeight + ' · ' + seconds + ' seconds · ' + exportFps() + ' fps';
}

durationInput.oninput = () => {
  const editing = canPosition() && time === positionTime();
  const progress = time / duration;
  pause();
  refreshTimeline();
  time = editing ? positionTime() : progress * duration;
  refresh();
};

exportSizeInput.onchange = () => {
  pause();
  refreshTimeline();
  refresh();
};

refreshTimeline();
photoStatus();
renderSlots();
refresh();
