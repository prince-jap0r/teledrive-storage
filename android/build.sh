#!/bin/bash
set -eu
export JAVA_HOME=${JAVA_HOME:-$(echo /tmp/sdk/amazon*)}
export PATH="$JAVA_HOME/bin:${BUILD_TOOLS:-/tmp/sdk/android-14}:$PATH"
jar=${ANDROID_JAR:-/tmp/sdk/android-34/android.jar}
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
mkdir "$t/assets" "$t/classes"
cp android/index.html src/app/globals.css public/{sky.jpg,mtcute.wasm,inter.woff2,font-license.txt} "$t/assets/"
npx esbuild android/main.jsx --bundle --minify --jsx=automatic --outfile="$t/assets/bundle.js" --target=chrome100
javac -source 8 -target 8 -classpath "$jar" -d "$t/classes" android/Drive.java
d8 --min-api 26 --lib "$jar" --output "$t" "$t"/classes/app/teledrive/local/*.class
aapt package -f -M android/AndroidManifest.xml -S android/res -I "$jar" -A "$t/assets" -F "$t/raw.apk"
(cd "$t" && zip -q raw.apk classes.dex)
zipalign -f 4 "$t/raw.apk" "$t/aligned.apk"
key=${KEYSTORE:-$HOME/.teledrive-test.jks}
if [ ! -f "$key" ];then
 openssl rand -hex 24 > "$key.pass"; chmod 600 "$key.pass"
 keytool -genkeypair -keystore "$key" -storepass:file "$key.pass" -alias tele -keyalg RSA -keysize 2048 -validity 7000 -dname 'CN=TeleDrive Test'
fi
apksigner sign --ks "$key" --ks-pass file:"$key.pass" --out public/TeleDrive.apk "$t/aligned.apk"
apksigner verify -v public/TeleDrive.apk
rm -f public/TeleDrive.apk.idsig
aapt dump badging public/TeleDrive.apk | head -9
