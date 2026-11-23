const fs = require('node:fs');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const {
  ACCESSIBILITY_SERVICE_CONFIG_XML,
  applyDistillShieldManifest,
} = require('./shield-manifest');

function withDistillShield(config) {
  config = withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = applyDistillShieldManifest(modConfig.modResults);
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const xmlDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'xml',
      );
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(
        path.join(xmlDir, 'distill_accessibility_config.xml'),
        ACCESSIBILITY_SERVICE_CONFIG_XML,
        'utf8',
      );
      return modConfig;
    },
  ]);

  return config;
}

module.exports = withDistillShield;
