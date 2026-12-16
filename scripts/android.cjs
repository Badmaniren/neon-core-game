// CI starts with an empty checkout. Local iterations reuse the same project.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const icon = require('../art/app-icon.cjs');
const { Surface } = require('../art/raster.cjs');

const app = 'android/app';
const main = path.join(app, 'src/main');
const res = path.join(main, 'res');
const gradle = path.join(app, 'build.gradle');
const existing = fs.existsSync(gradle);
const current = existing && fs.readFileSync(gradle,'utf8').match(/versionCode (\d+)/);
const build = Number(process.env.GITHUB_RUN_NUMBER || current?.[1] || 1);
if (!Number.isSafeInteger(build) || build < 1) throw Error('Invalid build number');

execFileSync(process.execPath, [require.resolve('@capacitor/cli/bin/capacitor'),
  existing ? 'sync' : 'add', 'android'], {stdio:'inherit'});

function patch(file, before, after) {
  const original = fs.readFileSync(file, 'utf8');
  if (typeof before === 'string' && original.includes(after)) return;
  const result = original.replace(before, after);
  if (result === original && !original.includes(after)) throw Error('Unknown Capacitor template: ' + file);
  fs.writeFileSync(file, result);
}

const manifest = path.join(main, 'AndroidManifest.xml');
patch(manifest, '<application', '<application android:appCategory="game"');
patch(manifest, '<activity', '<activity android:screenOrientation="sensorLandscape"');
patch(manifest, '<!-- Permissions -->', '<uses-permission android:name="android.permission.VIBRATE" />');
patch(gradle, /versionCode \d+\b/, 'versionCode ' + build);
patch(gradle, /versionName "1\.0(?:\.\d+)?"/, 'versionName "1.0.' + build + '"');

patch(path.join(res,'values/ic_launcher_background.xml'), '#FFFFFF', '#211026');
patch(path.join(res,'values/styles.xml'), '<item name="android:background">@drawable/splash</item>', [
  '<item name="android:background">@drawable/ashen_launch</item>',
  '<item name="windowSplashScreenBackground">#100D1A</item>',
  '<item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>',
  '<item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>'
].join('\n        '));
fs.writeFileSync(path.join(res,'drawable/ashen_launch.xml'), [
  '<layer-list xmlns:android="http://schemas.android.com/apk/res/android">',
  '  <item android:drawable="@color/ic_launcher_background" />',
  '  <item android:gravity="center" android:drawable="@mipmap/ic_launcher_foreground" />',
  '</layer-list>'
].join('\n'));

for (const [density, scale] of Object.entries({mdpi:1,hdpi:1.5,xhdpi:2,xxhdpi:3,xxxhdpi:4})) {
  const dest = path.join(res, 'mipmap-' + density);
  icon(48 * scale, 'legacy').save(path.join(dest, 'ic_launcher.png'));
  icon(48 * scale, 'round').save(path.join(dest, 'ic_launcher_round.png'));
  icon(108 * scale, 'foreground').save(path.join(dest, 'ic_launcher_foreground.png'));
}
// Keep Capacitor's legacy drawable name as a dark fallback for older devices.
const swatch = new Surface(2,2);
swatch.box(0,0,2,2,'100d1a');
for (const dir of fs.readdirSync(res)) {
  const file = path.join(res, dir, 'splash.png');
  if (dir.startsWith('drawable') && fs.existsSync(file)) swatch.save(file);
}
console.log('Android resources ready for Ashen Blade 1.0.' + build);
