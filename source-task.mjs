import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const sourceFiles = ['select-users.mjs', 'csv-header.mjs'];

export async function writeSource(dir, proposal) {
  const { predicate, header } = proposal;
  if (!/^(?:true|false|user\.status (?:===|!==) '(?:active|inactive)')$/.test(predicate) ||
      !/^(?:\[\]|\['(?:name|status)'(?:, '(?:name|status)')?\])$/.test(header) ||
      [predicate, header].some(value => typeof value !== 'string' || /[\r\n]/.test(value))) {
    throw new Error('方案包含当前示例不支持的源代码表达式');
  }
  await writeFile(join(dir, sourceFiles[0]), `export const selectUsers = users => users.filter(user => ${predicate});\n`);
  await writeFile(join(dir, sourceFiles[1]), `export const csvHeader = () => ${header};\n`);
}

export async function readSource(dir) {
  return Object.fromEntries(await Promise.all(
    sourceFiles.map(async file => [file, await readFile(join(dir, file), 'utf8')]),
  ));
}

export function checkSource(dir) {
  const probe = [
    "import { selectUsers } from './select-users.mjs';",
    "import { csvHeader } from './csv-header.mjs';",
    "const sets = [[], [{name:'A', status:'inactive'}, {name:'B', status:'active'}], [{name:'C',status:'pending'}]];",
    'console.log(JSON.stringify({header:csvHeader(), selections:sets.map(users=>selectUsers(users).map(user=>user.name))}));',
  ].join('\n');
  const result = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', probe], {
    cwd: dir, env: {}, timeout: 5000, encoding: 'utf8',
  }));
  return [
    { name: '导出表头为 name,status', passed: JSON.stringify(result.header) === '["name","status"]' },
    { name: '仅选择启用用户，覆盖空列表、混合列表和待启用状态', passed: JSON.stringify(result.selections) === '[[],["B"],[]]' },
  ];
}
