// Pure, idempotent AndroidManifest mutation for DISTILL Shield.
// Shared directly by `plugins/with-distill-shield.js` (Expo Prebuild) and Vitest unit tests.

const DISTILL_REQUIRED_PERMISSIONS = [
  'android.permission.PACKAGE_USAGE_STATS',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
];

const DISTILL_SERVICE_NAMES = {
  FOREGROUND: 'expo.modules.distillshield.ShieldForegroundService',
  OVERLAY: 'expo.modules.distillshield.FrictionOverlayService',
  ACCESSIBILITY: 'expo.modules.distillshield.ReelsBlockerAccessibilityService',
  BOOT_RECEIVER: 'expo.modules.distillshield.BootCompletedReceiver',
};

const ACCESSIBILITY_SERVICE_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
  android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged"
  android:accessibilityFeedbackType="feedbackGeneric"
  android:accessibilityFlags="flagReportViewIds|flagRetrieveInteractiveWindows"
  android:canRetrieveWindowContent="true"
  android:notificationTimeout="120"
  android:description="@string/app_name" />
`;

function applyDistillShieldManifest(manifest) {
  manifest.manifest.$ = {
    ...(manifest.manifest.$ || {}),
    'xmlns:tools': 'http://schemas.android.com/tools',
  };

  // 1. Permissions (deduplicated)
  const existingPerms = manifest.manifest['uses-permission'] || [];
  for (const perm of DISTILL_REQUIRED_PERMISSIONS) {
    const alreadyExists = existingPerms.some(
      (entry) => entry && entry.$ && entry.$['android:name'] === perm,
    );
    if (!alreadyExists) {
      const attrs = { 'android:name': perm };
      if (perm === 'android.permission.PACKAGE_USAGE_STATS') {
        attrs['tools:ignore'] = 'ProtectedPermissions';
      }
      existingPerms.push({ $: attrs });
    }
  }
  manifest.manifest['uses-permission'] = existingPerms;

  // 2. Scoped <queries> for launchable apps (avoids overbroad QUERY_ALL_PACKAGES)
  const queries = manifest.manifest.queries || [];
  const hasLauncherQuery = queries.some((q) => {
    const intents = (q && q.intent) || [];
    return intents.some((intent) => {
      const actions = (intent && intent.action) || [];
      return actions.some(
        (a) => a && a.$ && a.$['android:name'] === 'android.intent.action.MAIN',
      );
    });
  });

  if (!hasLauncherQuery) {
    queries.push({
      intent: [
        {
          action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
          category: [
            { $: { 'android:name': 'android.intent.category.LAUNCHER' } },
          ],
        },
      ],
    });
  }
  manifest.manifest.queries = queries;

  // 3. Application hardening + services & BootCompletedReceiver
  const apps = manifest.manifest.application || [];
  if (apps.length === 0) {
    throw new Error('AndroidManifest is missing <application> element.');
  }
  const mainApp = apps[0];
  // Security hardening: prevent ADB backup extraction & cleartext HTTP traffic
  mainApp.$ = {
    ...(mainApp.$ || {}),
    'android:allowBackup': 'false',
    'android:usesCleartextTraffic': 'false',
  };
  const services = mainApp.service || [];

  const upsertService = (name, definition) => {
    const idx = services.findIndex(
      (s) => s && s.$ && s.$['android:name'] === name,
    );
    if (idx >= 0) {
      services[idx] = definition;
    } else {
      services.push(definition);
    }
  };

  // Android 14+ specialUse Foreground Service (exported="false")
  upsertService(DISTILL_SERVICE_NAMES.FOREGROUND, {
    $: {
      'android:name': DISTILL_SERVICE_NAMES.FOREGROUND,
      'android:exported': 'false',
      'android:foregroundServiceType': 'specialUse',
    },
    property: [
      {
        $: {
          'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
          'android:value':
            'Digital wellbeing focus shield monitoring user-selected distracting apps and session budgets.',
        },
      },
    ],
  });

  // Friction Overlay Service (internal only, exported="false")
  upsertService(DISTILL_SERVICE_NAMES.OVERLAY, {
    $: {
      'android:name': DISTILL_SERVICE_NAMES.OVERLAY,
      'android:exported': 'false',
    },
  });

  // Surgical Reels/Shorts Accessibility Service (bound by system via BIND_ACCESSIBILITY_SERVICE)
  upsertService(DISTILL_SERVICE_NAMES.ACCESSIBILITY, {
    $: {
      'android:name': DISTILL_SERVICE_NAMES.ACCESSIBILITY,
      'android:exported': 'false',
      'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE',
    },
    'intent-filter': [
      {
        action: [
          {
            $: {
              'android:name': 'android.accessibilityservice.AccessibilityService',
            },
          },
        ],
      },
    ],
    'meta-data': [
      {
        $: {
          'android:name': 'android.accessibilityservice',
          'android:resource': '@xml/distill_accessibility_config',
        },
      },
    ],
  });

  mainApp.service = services;

  // BootCompletedReceiver (protected by RECEIVE_BOOT_COMPLETED permission + Kotlin action check)
  const receivers = mainApp.receiver || [];
  const bootDef = {
    $: {
      'android:name': DISTILL_SERVICE_NAMES.BOOT_RECEIVER,
      'android:enabled': 'true',
      'android:exported': 'true',
      'android:permission': 'android.permission.RECEIVE_BOOT_COMPLETED',
    },
    'intent-filter': [
      {
        action: [
          { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
          { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
        ],
      },
    ],
  };

  const bootIdx = receivers.findIndex(
    (r) =>
      r && r.$ && r.$['android:name'] === DISTILL_SERVICE_NAMES.BOOT_RECEIVER,
  );
  if (bootIdx >= 0) {
    receivers[bootIdx] = bootDef;
  } else {
    receivers.push(bootDef);
  }
  mainApp.receiver = receivers;

  return manifest;
}

module.exports = {
  DISTILL_REQUIRED_PERMISSIONS,
  DISTILL_SERVICE_NAMES,
  ACCESSIBILITY_SERVICE_CONFIG_XML,
  applyDistillShieldManifest,
};
