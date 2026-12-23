/* OCR: фото/скан заметок или слайдов → текст конспекта.
 * Два движка (настройки – localStorage gpw-ocr, панель «Конспект»):
 *  – tesseract: Tesseract.js 5 (rus+eng) прямо в программе, бесплатно, но только ПЕЧАТНЫЙ текст;
 *    движок и языковые данные грузятся с CDN при первом вызове (нужен интернет), worker живёт между вызовами.
 *  – yandex: Yandex Vision OCR, модель handwritten – умеет РУКОПИСЬ (русский+английский), нужны Api‑Key и folder id;
 *    тарифицировано облаком, распознавание идёт через сеть.
 *  – mws: MWS GPT Model Hub (mws.ru, МТС) – LLM с глазами (например gemma-4-31b-it) читает фото и переписывает
 *    рукопись слово в слово; OpenAI-совместимый API, нужен API-ключ сервисного аккаунта с ролью gpt.inferencer.
 * Входы: кнопка «Фото → текст…» и вставка картинки из буфера (вкладка «Конспект»), фото с телефона (/api/ocr). */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  const O = (GP.ocr = {});
  const CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  const CFG_KEY = 'gpw-ocr';
  const YA_HOSTS = ['https://ai.api.cloud.yandex.net/ocr/v1/recognizeText', 'https://ocr.api.cloud.yandex.net/ocr/v1/recognizeText'];
  let worker = null, pending = null;

  /* ---------- настройки ---------- */
  O.cfg = () => {
    try {
      const c = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
      const provider = ['yandex', 'mws'].indexOf(c.provider) >= 0 ? c.provider : 'tesseract';
      return { provider, key: c.key || '', folder: c.folder || '', mwsKey: c.mwsKey || '', mwsModel: c.mwsModel || 'gemma-4-31b-it' };
    } catch (e) {
      return { provider: 'tesseract', key: '', folder: '', mwsKey: '', mwsModel: 'gemma-4-31b-it' };
    }
  };
  O.setCfg = (patch) => {
    const c = Object.assign(O.cfg(), patch || {});
    localStorage.setItem(CFG_KEY, JSON.stringify(c));
    return c;
  };

  const loadScript = () =>
    globalThis.Tesseract
      ? Promise.resolve()
      : new Promise((res, rej) => {
          const s = document.createElement('script');
          s.src = CDN;
          s.onload = res;
          s.onerror = () => rej(new Error('Не удалось загрузить движок OCR (нужен интернет)'));
          document.head.appendChild(s);
        });

  /** worker один на все вызовы; параллельные recognize ждут тот же промис */
  async function ensure(onProgress) {
    if (worker) return worker;
    if (!pending) {
      pending = (async () => {
        await loadScript();
        onProgress && onProgress('Загружается движок OCR…');
        const w = await Tesseract.createWorker(['rus', 'eng'], Tesseract.OEM.LSTM_ONLY, {
          logger: (m) => {
            if (!onProgress) return;
            if (m.status === 'recognizing text') onProgress('Распознаю текст: ' + Math.round(m.progress * 100) + '%');
            else if (m.status && m.status.indexOf('loading') === 0) onProgress('Загружаю язык: ' + Math.round((m.progress || 0) * 100) + '%');
          },
        });
        worker = w;
        return w;
      })();
      pending.catch(() => {});
    }
    try {
      await pending;
      return worker;
    } finally {
      if (worker) pending = null;
    }
  }

  async function tesseractRecognize(blob, onProgress) {
    const w = await ensure(onProgress);
    const url = URL.createObjectURL(blob);
    try {
      const r = await w.recognize(url);
      return { text: clean(r.data.text), confidence: r.data.confidence };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const toBase64 = (blob) =>
    new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result).replace(/^data:[^,]*,/, ''));
      fr.onerror = () => rej(new Error('Не удалось прочитать изображение'));
      fr.readAsDataURL(blob);
    });

  /** Yandex Vision OCR, модель handwritten: рукопись ru+en. Нужны key и folder в настройках. */
  async function yandexRecognize(blob, onProgress) {
    const { key, folder } = O.cfg();
    if (!key || !folder) throw new Error('Yandex OCR: задайте Api‑Key и Folder ID в настройках (вкладка «Конспект»)');
    const mime = /png/i.test(blob.type || '') ? 'PNG' : 'JPEG';
    onProgress && onProgress('Отправляю фото в Yandex OCR (рукопись)…');
    const content = await toBase64(blob);
    let lastErr = null;
    for (const host of YA_HOSTS) {
      try {
        const r = await fetch(host, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Api-Key ' + key, 'x-folder-id': folder, 'x-data-logging-enabled': 'true' },
          body: JSON.stringify({ mimeType: mime, languageCodes: ['ru', 'en'], model: 'handwritten', content }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
          const msg = (j && j.message) || ('HTTP ' + r.status);
          throw new Error(/UNAUTHENTICATED|401/.test(msg) ? 'Yandex OCR: неверный Api‑Key' : /PERMISSION_DENIED|FORBIDDEN|403/.test(msg) ? 'Yandex OCR: нет прав (проверьте folder ID и роль ai.vision.user)' : 'Yandex OCR: ' + msg);
        }
        const ann = j && j.result && j.result.textAnnotation;
        let conf;
        try {
          const cs = (ann.blocks || []).flatMap((b) => (b.lines || []).map((l) => l.confidence || 0)).filter((v) => v > 0);
          if (cs.length) conf = Math.round((cs.reduce((a, v) => a + v, 0) / cs.length) * 100) / 100;
        } catch (e) { /* уверенность не критична */ }
        return { text: clean(ann && ann.fullText), confidence: conf };
      } catch (e) {
        lastErr = e;
        if (e && e.name === 'TypeError') {
          lastErr = new Error('Браузер заблокировал запрос к Yandex OCR. Запускайте программу через start-windows.bat — там запросы разрешены.');
          break; // CORS не лечится вторым хостом
        }
      }
    }
    throw lastErr || new Error('Yandex OCR: не удалось выполнить запрос');
  }

  /** уменьшить фото до maxDim по большей стороне (для LLM деталей 2000 px хватает, а платишь за каждый токен) */
  async function shrinkBlob(blob, maxDim) {
    try {
      const bmp = await createImageBitmap(blob);
      if (Math.max(bmp.width, bmp.height) <= maxDim) return blob;
      const k = maxDim / Math.max(bmp.width, bmp.height);
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const out = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.92));
      return out || blob;
    } catch (e) { return blob; }
  }

  /** MWS GPT Model Hub: LLM с поддержкой изображений переписывает рукопись с фото. */
  async function mwsRecognize(blob, onProgress) {
    const { mwsKey, mwsModel } = O.cfg();
    if (!mwsKey) throw new Error('MWS GPT: задайте API‑ключ сервисного аккаунта (роль gpt.inferencer) в настройках');
    onProgress && onProgress('Отправляю фото в ' + (mwsModel || 'gemma-4-31b-it') + ' (MWS)…');
    blob = await shrinkBlob(blob, 2000);
    const fr = new FileReader();
    const dataUrl = await new Promise((res, rej) => { fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('Не удалось прочитать изображение')); fr.readAsDataURL(blob); });
    const prompt = 'На фото – страница конспекта, написанная ОТ РУКИ на русском (встречаются английские вставки вроде UI/UX, названия интерфейсов, аббревиатуры). ' +
      'Перепиши текст СЛОВО В СЛОВО, построчно, как написано: сохрани абзацы, переносы слов через дефис на следующей строке слей (например «инфраструк-туры» → «инфраструктуры»), ' +
      'сохрани цифры и латиницу. Ничего не добавляй и не пересказывай – только текст с фото. Если слово не читается, поставь [?].';
    let r;
    try {
      r = await fetch('https://api.gpt.mws.ru/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + mwsKey },
        body: JSON.stringify({
          model: mwsModel || 'gemma-4-31b-it',
          temperature: 0,
          max_completion_tokens: 4096,
          messages: [
            { role: 'system', content: 'Ты распознаёшь рукописные конспекты. Отвечаешь только текстом с фото, без комментариев и оформления.' },
            { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }] },
          ],
        }),
      });
    } catch (e) {
      if (e && e.name === 'TypeError') throw new Error('Браузер заблокировал запрос к MWS. Запускайте программу через start-windows.bat — там запросы разрешены.');
      throw e;
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (j && (j.message || j.error)) || ('HTTP ' + r.status);
      throw new Error(/401|UNAUTH/.test(String(msg)) ? 'MWS GPT: неверный API‑ключ' : /403|PERMISSION|FORBIDDEN/.test(String(msg)) ? 'MWS GPT: нет прав (проверьте роль gpt.inferencer у сервисного аккаунта)' : 'MWS GPT: ' + msg);
    }
    const text = cleanLlm(j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
    if (!text) throw new Error('MWS GPT: модель вернула пустой ответ');
    return { text };
  }

  function cleanLlm(t) {
    return String(t || '')
      .replace(/```[a-z]*\n?/gi, '')
      .replace(/```/g, '')
      .trim();
  }

  /** image Blob/File → { text, confidence }; движок выбирается по настройкам */
  O.recognize = async (blob, onProgress) => {
    const p = O.cfg().provider;
    if (p === 'yandex') return yandexRecognize(blob, onProgress);
    if (p === 'mws') return mwsRecognize(blob, onProgress);
    return tesseractRecognize(blob, onProgress);
  };

  /** проверка настроек: распознаём крошечную картинку-пустышку, важен сам факт ответа сервера */
  O.test = async () => {
    const p = O.cfg().provider;
    if (p === 'tesseract') return { ok: true, msg: 'Tesseract: проверка не нужна, всё работает локально' };
    if (p === 'mws') {
      try {
        const px = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAKklEQVR4nGP8//8/AzGAiShVDAwM/1kYGBgYGLCwsLBABsYCGjEwMAAAAP//wdkGAtkLJdQAAAAASUVORK5CYII=';
        const bin = atob(px);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        await mwsRecognize(new Blob([arr], { type: 'image/png' }), null);
        return { ok: true, msg: 'MWS GPT отвечает: настройки верные' };
      } catch (e) {
        return { ok: false, msg: e.message || String(e) };
      }
    }
    const px = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAKklEQVR4nGP8//8/AzGAiShVDAwM/1kYGBgYGLCwsLBABsYCGjEwMAAAAP//wdkGAtkLJdQAAAAASUVORK5CYII=';
    const bin = atob(px);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    try {
      await yandexRecognize(new Blob([arr], { type: 'image/png' }), null);
      return { ok: true, msg: 'Yandex OCR отвечает: настройки верные' };
    } catch (e) {
      return { ok: false, msg: e.message || String(e) };
    }
  };

  O.busy = () => !!pending;

  function clean(t) {
    return String(t || '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  O.clean = clean;
})();
