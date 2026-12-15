export const users = [
  { name: '林小晴', status: 'active' },
  { name: '陈,楠', status: 'inactive' },
  { name: '吴天', status: 'active' },
];

export const base = { includeHeader: false, activeOnly: false };
export const request = '给用户管理增加 CSV 导出。第一行是 name,status，只导出启用用户。';

export function renderCsv(config) {
  const quote = value => /[",\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
  const rows = users
    .filter(user => !config.activeOnly || user.status === 'active')
    .map(user => [user.name, user.status].map(quote).join(','));
  if (config.includeHeader) rows.unshift('name,status');
  return rows.join('\n') + '\n';
}

export function verify(config) {
  const lines = renderCsv(config).trimEnd().split('\n');
  return [
    { name: '第一行包含列名', passed: lines[0] === 'name,status' },
    { name: '只导出启用用户', passed: lines.filter(line => line !== 'name,status').join('\n') === '林小晴,active\n吴天,active' },
  ];
}
