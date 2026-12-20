// Local language model for the Christmas at Rochuspark chat, run in a worker so the slides
// keep moving while it thinks. It loads a small instruct model with Transformers.js from the
// Hugging Face Hub on first use (the browser caches it for later visits) and writes short
// chat messages: answers to what the user typed, or new heckles about the line being sung.
// Nothing leaves the device apart from the model download.
import { env, pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

/** The model: small enough for a browser, good enough at one dry sentence. */
const MODEL = 'onnx-community/Qwen2.5-0.5B-Instruct';
/**
 * Weights per device: 4-bit everywhere (about 480 MB with 16-bit floats on the GPU, 790 MB on
 * the CPU). The 8-bit version is smaller for the CPU but writes nonsense at this model size.
 */
const DTYPE = { webgpu: 'q4f16', wasm: 'q4' };
/** Upper bound for one chat message, in tokens. */
const MAX_NEW_TOKENS = 32;
/** Sampling: some variety, but not so much that the small model wanders off. */
const SAMPLING = { do_sample: true, temperature: 0.8, top_k: 40, repetition_penalty: 1.1 };

env.allowLocalModels = false;

/** @type {Promise<Function> | null} */
let generatorPromise = null;

/**
 * Loads the model once: on the GPU when the browser has WebGPU, else on the CPU. A graphics
 * card can still fail to run the model (some lack the 16-bit floats it needs), so a failure
 * there falls back to the CPU.
 */
function load() {
  generatorPromise ??= (async () => {
    const hasGpu = Boolean(await navigator.gpu?.requestAdapter?.().catch(() => null));
    if (hasGpu) {
      try {
        return await loadOn('webgpu');
      } catch {
        // Fall through to the CPU.
      }
    }
    return loadOn('wasm');
  })();
  return generatorPromise;
}

/**
 * Loads the model on one device and tells the page when it is ready.
 * @param {'webgpu' | 'wasm'} device
 */
async function loadOn(device) {
  // Download progress per file, summed up for one percentage on the page.
  const files = new Map();
  const generator = await pipeline('text-generation', MODEL, {
    device,
    dtype: DTYPE[device],
    progress_callback: (p) => {
      if (p.status !== 'progress' || !p.total) return;
      files.set(p.file, { loaded: p.loaded, total: p.total });
      let loaded = 0;
      let total = 0;
      for (const f of files.values()) { loaded += f.loaded; total += f.total; }
      postMessage({ type: 'progress', loaded, total });
    },
  });
  postMessage({ type: 'ready', device });
  return generator;
}

/**
 * Cleans what the model wrote down to one chat line: first line, no quotes, no name prefix.
 * @param {string} text
 */
function oneLine(text) {
  let line = text.trim().split('\n').find((l) => l.trim()) ?? '';
  line = line.replace(/^`+|`+$/g, '');
  line = line.replace(/^[^:]{1,40}:\s+/, '');             // "Kevin: ..." → "..."
  line = line.replace(/^["“'”]+|["“'”]+$/g, '').trim();
  return line.length > 200 ? `${line.slice(0, 197).trimEnd()}…` : line;
}

// The page sends { type: 'load' } once, then { type: 'generate', id, messages }; requests run
// one after another, which is what the worker's message queue does anyway with the await.
let queue = Promise.resolve();
onmessage = ({ data }) => {
  if (data.type === 'load') {
    load().catch((error) => postMessage({ type: 'error', message: error.message || String(error) }));
    return;
  }
  if (data.type !== 'generate') return;
  queue = queue.then(async () => {
    try {
      const generator = await load();
      const [out] = await generator(data.messages, { max_new_tokens: MAX_NEW_TOKENS, ...SAMPLING });
      const reply = out.generated_text.at(-1)?.content ?? '';
      postMessage({ type: 'result', id: data.id, text: oneLine(reply) });
    } catch (error) {
      postMessage({ type: 'result', id: data.id, text: '', error: error.message || String(error) });
    }
  });
};
