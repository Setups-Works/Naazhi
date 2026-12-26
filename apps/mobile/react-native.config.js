const fs = require("node:fs");
const path = require("node:path");

// Firebase on iOS needs GoogleService-Info.plist (see app.config.js). Without it analytics is off there, and its native part is left out:
// it would only stop `pod install`, which refuses Firebase in an app built with static libraries. Android keeps it.
const firebaseOnIos = fs.existsSync(path.join(__dirname, "GoogleService-Info.plist"));
const off = { platforms: { ios: null } };

module.exports = { dependencies: firebaseOnIos ? {} : { "@react-native-firebase/app": off, "@react-native-firebase/analytics": off } };
