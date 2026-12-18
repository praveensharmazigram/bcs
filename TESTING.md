# Testing BCS

Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.

## Automatic checks (on the PC)
```powershell
cd "C:\Users\Praveen\Documents\Web Apps\BCS\bcs-app"; npm test
```
```powershell
cd "C:\Users\Praveen\Documents\Web Apps\BCS\bcs-app"; npm run build
```

## On an Android phone with a USB cable (works on this PC)
First time only:
1. Download `https://dl.google.com/android/repository/platform-tools-latest-windows.zip` in the browser (to Downloads). The script unpacks it.
2. On the phone: Settings › About phone › tap **Build number** 7 times, then Developer options › turn on **USB debugging**.

Every time:
1. Stop any old BCS server (Ctrl+C in its terminal).
2. Run (live reload):
   ```powershell
   cd "C:\Users\Praveen\Documents\Web Apps\BCS\bcs-app"; npm run phone:usb
   ```
   or, to test install, offline mode and "Keep my data":
   ```powershell
   cd "C:\Users\Praveen\Documents\Web Apps\BCS\bcs-app"; npm run phone:usb:preview
   ```
3. Plug in the phone and tap **Allow** on "Allow USB debugging?".
4. On the phone, open Chrome at `http://localhost:5173` (or `http://localhost:4173` for the preview).
5. If Windows asks for an admin password, press **Cancel**; USB testing does not need the network.
6. For install: Chrome menu › **Install app**, open BCS from the home screen icon, then Menu › Backup › Keep my data.

## Other ways
- **Wi-Fi:** `npm run phone` (needs the Wi-Fi set to Private and Node allowed in Windows Firewall).
- **Online link for iPhone and Android:** `npm run web`, drag `dist` onto Netlify Drop, open the link on the phone.

## What to check after each update
- Theme stays the same on every screen, including the camera (Light is the default).
- Camera reads a card placed anywhere in the picture, also sideways or upside down.
- Bit can be dragged anywhere and stays there after a reload.
- Settings › Look: tap sound and vibration switch on and off.
- A dropdown value or custom field removed on one phone disappears on a linked phone.
