import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../src/bootstrap.js',import.meta.url),'utf8');
test('file mode shows a usable launch instruction instead of an endless loader',()=>{
  const heading={},button={},message={},loading={style:{}},fatal={hidden:true,querySelector(selector){return selector==='h2'?heading:button;}};
  const elements={loading,fatal,'fatal-message':message};
  const location={protocol:'file:',href:'file:///project/index.html'};
  runInNewContext(source,{document:{getElementById:id=>elements[id]},location});
  assert.equal(loading.style.display,'none');assert.equal(fatal.hidden,false);
  assert.match(message.textContent,/启动演示\.cmd/);assert.match(heading.textContent,/本地服务/);
  button.onclick();assert.equal(location.href,'http://127.0.0.1:4173/');
});
