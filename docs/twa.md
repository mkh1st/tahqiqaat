# Install Tahqiqaat on Android

The web app can be installed directly from Chrome on a supported device. Open the deployed HTTPS site and use **অ্যাপ ইনস্টল করুন** when Chrome offers installation, or use Chrome’s install menu. Open a discussion online before trying to read it offline.

## Build the Trusted Web Activity

1. Deploy to the permanent HTTPS origin and set `APP_URL` to that origin. Open its `/manifest.webmanifest` and confirm the 192 and 512 px PNGs load.
2. In a separate packaging directory, run `npx @bubblewrap/cli init --manifest=https://YOUR-HOST/manifest.webmanifest`. Use **app.tahqiqaat** as the Android application ID. In the generated `twa-manifest.json`, confirm `host` matches the deployment, `startUrl` is `/`, and the icon URLs point to the deployed PNGs.
3. Run `npx @bubblewrap/cli build`. Keep the keystore outside this repository. Use the SHA-256 fingerprint of the certificate that signs the installed app. For Google Play App Signing, copy the **app signing certificate** SHA-256 from Play Console.
4. Set `TWA_SHA256_FINGERPRINT` to the 32 colon-separated hex pairs and redeploy. The public HTTPS `/.well-known/assetlinks.json` should return HTTP 200 and JSON containing the same package ID and fingerprint.
5. Validate the deployed origin with [Google Digital Asset Links](https://developers.google.com/digital-asset-links/tools/generator). Then install the matching signed APK on an Android device and confirm it opens without the browser toolbar. [Chrome’s Android signing guide](https://developer.chrome.com/docs/android/trusted-web-activity/android-for-web-devs)

## Offline behavior

Chrome can reopen up to 12 previously loaded discussion pages for the same browser session partition for up to 24 hours. Private offline reading uses the Cookie Store API. Unsupported browsers show the offline screen instead. The snapshot contains board content on this browser profile. Clear site data on shared devices. Server-side deactivation takes effect online immediately and cannot invalidate a snapshot while the device is disconnected.

Private snapshots are read-only, and Kitab attachments remain online-only. Public Final Docs use a separate cache.
