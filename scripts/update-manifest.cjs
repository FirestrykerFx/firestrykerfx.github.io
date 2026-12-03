const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'));
const source = html.toString('utf8');
const version = source.match(/const APP_VERSION = '([0-9.]+)'/)[1];
const releaseMessages = ['release.sync330', 'release.auth330', 'release.images330'].map(key => {
    const line = source.split('\n').find(line => line.trimStart().startsWith("'" + key + "': "));
    return line.match(/\['([^']+)', '([^']+)'\]/).slice(1);
});
const manifest = {
    version,
    url: 'https://firestrykerfx.github.io/index.html',
    sha256: crypto.createHash('sha256').update(html).digest('hex'),
    changelog: releaseMessages.map(messages => messages[1]),
    changelogPtBr: releaseMessages.map(messages => messages[0])
};
const file = path.join(root, 'version.json');
const expected = JSON.stringify(manifest, null, 2) + '\n';

if (process.argv.includes('--check')) {
    if (fs.readFileSync(file, 'utf8') !== expected) {
        console.error('Manifest is stale; run npm run manifest.');
        process.exit(1);
    }
    console.log('Manifest version, URL, changelog and SHA-256 match index.html.');
} else {
    fs.writeFileSync(file, expected);
    console.log('Updated local version.json for ' + version);
}
