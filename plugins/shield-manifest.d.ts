export declare const DISTILL_REQUIRED_PERMISSIONS: readonly string[];

export declare const DISTILL_SERVICE_NAMES: {
  readonly FOREGROUND: string;
  readonly OVERLAY: string;
  readonly ACCESSIBILITY: string;
  readonly BOOT_RECEIVER: string;
};

export declare const ACCESSIBILITY_SERVICE_CONFIG_XML: string;

export interface AndroidManifestLike {
  manifest: {
    $?: Record<string, string>;
    'uses-permission'?: Array<{ $?: Record<string, string> }>;
    queries?: Array<Record<string, unknown>>;
    application?: Array<Record<string, unknown>>;
  };
}

export declare function applyDistillShieldManifest<T extends AndroidManifestLike>(
  manifest: T,
): T;
