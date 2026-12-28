Band Coach for Windows - test build
===================================

This is a test build for trying Band Coach on your own PC. It is not the
Store version and it does not replace it.

First: extract the zip. Right-click the zip, choose "Extract All", and
work from the new folder. The files do not work from inside the zip.

1. Try this first: "Install Band Coach test.cmd"
   Double-click it. What you may see:
   - "Windows protected your PC": click "More info", then "Run anyway".
     Windows shows this for any file downloaded from the internet that
     it has not seen before.
   - "Do you want to allow this app to make changes to your device?":
     choose Yes. It is asked once. It lets this PC trust this one test
     build, and allows apps from outside the Store if that was off.
   When it says "Installed", open the Start menu and type
   "Band Coach Test". The window stays open until you press a key.

2. If it will not install: "Run Band Coach without installing.cmd"
   Double-click it. The app starts straight from the "app" folder and
   nothing is installed. Windows may show "Windows protected your PC"
   again: "More info", then "Run anyway". Keep the folder where it is
   while you use the app.

3. To take it off: "Remove Band Coach test.cmd"
   It uninstalls the test build with its practice data, and asks once
   (choose Yes) to stop this PC trusting the test build. If the install
   had to allow apps from outside the Store, that goes back to how it
   was. Delete this folder only after running it. If you only used
   step 2, just delete the folder.

Good to know
- The installed test build and the no-install copy each keep their own
  practice data, apart from the Store version and from each other.
- If the install fails, "install-log.txt" appears in this folder and
  says what happened. Send that file with your report.
- The install works for one year from the day the zip was built.
- What is in the "package" folder: the app package (.appx), the public
  half of the certificate that signed it (.cer), and the two scripts
  the .cmd files run. The certificate was made for this one build and
  its private half was deleted when the build finished.
