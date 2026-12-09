const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '../assets/js/docs.js'), 'utf8');

function fixture() {
  const handlers = new Map();
  const requests = [];
  function element() {
    return {
      children: [],
      append(...children) { this.children.push(...children); },
      appendChild(child) { this.children.push(child); },
      replaceChildren(...children) { this.children = children; },
      get childElementCount() { return this.children.length; },
    };
  }
  const input = {
    value: '',
    addEventListener(type, handler) { handlers.set(type, handler); },
  };
  const panel = {
    ...element(),
    classList: { toggle() {}, add() {}, remove() {} },
  };
  const location = new URL('https://docs.example.test/');
  const document = {
    activeElement: input,
    documentElement: { dataset: {} },
    getElementById: id => ({ 'docs-search': input, 'docs-search-results': panel })[id] ?? null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    createDocumentFragment: element,
    createElement: element,
  };
  vm.runInNewContext(source, {
    URL, document,
    window: { location, addEventListener() {} },
    fetch: (url) => new Promise(resolve => requests.push({ url, resolve })),
  });
  return {
    requests,
    text() {
      function collect(el) {
        return (el.textContent || '') + el.children.map(collect).join('');
      }
      return collect(panel);
    },
    type(value) {
      input.value = value;
      handlers.get('input')();
    },
    escape() { handlers.get('keydown')({ key: 'Escape' }); },
  };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

test('loads the search index only for a nonempty query and shares the request', async () => {
  const page = fixture();
  assert.equal(page.requests.length, 0);
  page.type('   ');
  assert.equal(page.requests.length, 0);
  page.type('different');
  page.type('first guide');
  assert.equal(page.requests.length, 1);
  assert.equal(page.requests[0].url, '/assets/js/docs-search-index.json');
  assert.match(page.text(), /Loading search/);
  page.requests[0].resolve({
    ok: true,
    json: async () => ({
      schema_version: 'docs-search/v1',
      items: [{ title: 'First guide', url: '/guides/first/', route: 'guides/first/' }],
    }),
  });
  await flush();
  assert.match(page.text(), /First guide/);
  page.type('missing');
  assert.match(page.text(), /No results found/);
  assert.equal(page.requests.length, 1);
});

test('reports a failed index load and retries on the next distinct input', async () => {
  const page = fixture();
  page.type('guide');
  page.requests[0].resolve({ ok: false });
  await flush();
  assert.match(page.text(), /Search is unavailable/);
  page.type('guide again');
  assert.equal(page.requests.length, 2);
  page.escape();
  page.requests[1].resolve({ ok: false });
  await flush();
  assert.equal(page.text(), '');
});
