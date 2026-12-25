const sceneSelect = document.querySelector('#scene');
const notes = new Map();
const columns = ['legacy', 'hybrid'];
const fields = ['seed', 'resolution', 'guidance', 'route', 'reference', 'referenceDescription', 'suffix', 'negative'];
const comparison = document.querySelector('#comparison-status');
let scene = scenes[0];

function option(value, title) {
    return new Option(title, value);
}

function entry(column) {
    const strategy = columns[column];
    const key = `${scene.id}/${column}/${strategy}`;
    if (!notes.has(key)) {
        notes.set(key, {
            scene: scene.id, column: column === 0 ? 'A' : 'B', strategy,
            prompt: strategy === 'legacy' ? archive[scene.id] : scene.prompts[strategy],
            seed: '42', resolution: '768x768', guidance: '7', route: 'standard',
            reference: '', referenceDescription: '', suffix: '', negative: '', notes: '',
            image: null,
        });
    }
    return notes.get(key);
}

function finalPrompt(data) {
    return [data.prompt.trim(), data.suffix.trim()].filter(Boolean).join(', ');
}

function snapshot(data) {
    return { finalPrompt: finalPrompt(data), ...Object.fromEntries(fields.map(field => [field, data[field]])) };
}

function updateComparison() {
    const [left, right] = [entry(0), entry(1)];
    const differences = fields.filter(field => left[field] !== right[field]);
    const labels = {
        seed: 'seed', resolution: 'размер', guidance: 'guidance', route: 'маршрут',
        reference: 'референс', referenceDescription: 'описание rigen', suffix: 'суффикс', negative: 'негативный промпт',
    };
    if (differences.length) comparison.textContent = 'Различаются ' + differences.map(field => labels[field]).join(', ') + '.';
    else if (!left.seed) comparison.textContent = 'Seed не указан. Сравнение потребует повторов.';
    else comparison.textContent = 'В обеих колонках заданы одинаковые параметры.';
}

function renderArchive() {
    const panel = document.querySelector('#archive');
    panel.replaceChildren();
    for (const [file, description] of [
        [scene.image, 'Showcase · исходная генерация'],
        [scene.referenceImage, 'Showcase · rigen с аватаром'],
    ]) {
        if (!file) continue;
        const figure = document.createElement('figure');
        const image = new Image();
        image.src = '../docs/assets/' + file;
        image.alt = `${scene.title}. ${description}`;
        const link = document.createElement('a');
        link.href = image.src;
        link.target = '_blank';
        link.rel = 'noopener';
        link.append(image);
        const caption = document.createElement('figcaption');
        caption.textContent = description + ', seed неизвестен';
        figure.append(link, caption);
        panel.append(figure);
    }
    if (scene.id === 'market') {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'Две исторические попытки выбрали предыдущую сцену';
        const retry = document.createElement('p');
        retry.textContent = archive.marketRetry;
        details.append(summary, retry);
        panel.append(details);
    }
}

function renderColumn(column) {
    const sceneTitle = scene.title;
    const data = entry(column);
    const card = document.querySelector('#variant').content.firstElementChild.cloneNode(true);
    const strategy = card.querySelector('[data-strategy]');
    card.querySelector('.strategy-label span').textContent = data.column;
    strategy.append(...Object.entries(strategies).map(([id, title]) => option(id, title)));
    strategy.value = data.strategy;
    strategy.addEventListener('change', () => {
        columns[column] = strategy.value;
        card.replaceWith(renderColumn(column));
        updateComparison();
    });

    const copy = card.querySelector('.copy');
    const composed = card.querySelector('.composed');
    const promptStatus = card.querySelector('.prompt-status');
    const imageStatus = card.querySelector('.image-status');
    const preview = card.querySelector('.preview img');
    const empty = card.querySelector('.preview p');
    const picker = card.querySelector('input[type=file]');
    let fileSelection = 0;
    const update = () => {
        const prompt = finalPrompt(data);
        composed.value = prompt;
        const valid = Boolean(data.prompt.trim()) && prompt.length <= 2000;
        copy.disabled = !valid;
        promptStatus.classList.toggle('warning', !valid);
        promptStatus.value = `${prompt.length}/2000 знаков`;
        if (data.image) {
            const changed = JSON.stringify(data.image.parameters) !== JSON.stringify(snapshot(data));
            const warning = changed ? ' · текст или параметры изменились после добавления файла' : '';
            imageStatus.value = data.image.name + warning;
            imageStatus.classList.toggle('warning', changed);
            preview.src = data.image.url;
            preview.alt = `${sceneTitle}. ${strategies[data.strategy]}`;
        }
        preview.hidden = !data.image;
        empty.hidden = Boolean(data.image);
    };
    for (const input of card.querySelectorAll('[data-field]')) {
        const field = input.dataset.field;
        input.value = data[field];
        input.addEventListener('input', () => {
            data[field] = input.value;
            update();
            updateComparison();
        });
    }
    picker.addEventListener('change', async () => {
        const file = picker.files[0];
        if (!file) return;
        picker.value = '';
        const current = ++fileSelection;
        const parameters = snapshot(data);
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.src = url;
        try {
            await image.decode();
        } catch {
            URL.revokeObjectURL(url);
            if (current === fileSelection) imageStatus.value = 'Не удалось прочитать изображение.';
            return;
        }
        if (current !== fileSelection) {
            URL.revokeObjectURL(url);
            return;
        }
        if (data.image) URL.revokeObjectURL(data.image.url);
        data.image = { url, name: file.name, width: image.naturalWidth, height: image.naturalHeight, parameters };
        update();
    });
    copy.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(composed.value);
            promptStatus.value = 'Скопировано';
        } catch {
            card.querySelector('details').open = true;
            composed.focus();
            composed.select();
            promptStatus.value = 'Текст выделен. Нажмите Ctrl+C.';
        }
    });
    update();
    return card;
}

function render() {
    document.querySelector('#scene-title').textContent = scene.title;
    document.querySelector('#context').textContent = scene.context;
    document.querySelector('#check').textContent = scene.check;
    renderArchive();
    document.querySelector('#variants').replaceChildren(renderColumn(0),renderColumn(1));
    updateComparison();
}

sceneSelect.append(...scenes.map(record => option(record.id, record.title)));
sceneSelect.addEventListener('change', () => {
    scene = scenes.find(record => record.id === sceneSelect.value);
    render();
});
document.querySelector('#preset').addEventListener('click', () => {
    for (const column of [0,1]) Object.assign(entry(column), presets[scene.style]);
    render();
});
document.querySelector('#export').addEventListener('click', () => {
    const runs = [...notes.values()].map(({image, ...data}) => ({
        ...data,
        finalPrompt: finalPrompt(data),
        image: image && {name: image.name, width: image.width, height: image.height, parameters: image.parameters},
    }));
    const report = {version: 1, savedAt: new Date().toISOString(), runs};
    const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'perchance-prompt-lab.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),5000);
});
render();
