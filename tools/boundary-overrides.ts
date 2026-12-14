const LAYERS = ["domain", "application", "infrastructure", "presentation"] as const;

type Layer = (typeof LAYERS)[number];

interface RestrictedPattern {
  regex: string;
  message: string;
}

export interface BoundaryOverride {
  files: string[];
  rules: { "no-restricted-imports": ["error", { patterns: RestrictedPattern[] }] };
}

const climbingTo = (...segments: string[]): string =>
  `^(\\./)?(\\.\\./)+([^/]+/)*(${segments.join("|")})(/|$)`;

const PACKAGES = {
  solid: { regex: "^solid-js(/|$)", message: "solid-js só em presentation/ e app/." },
  tauri: { regex: "^@tauri-apps/", message: "@tauri-apps só em infrastructure/ e app/." },
  valibot: { regex: "^valibot(/|$)", message: "valibot só na fronteira de infrastructure/." },
} satisfies Record<string, RestrictedPattern>;

const APP: RestrictedPattern[] = [
  { regex: "^@app(/|$)", message: "Só o app/ conhece o composition root." },
  { regex: climbingTo("app"), message: "Só o app/ conhece o composition root." },
];

const FORBIDDEN: Record<Layer, { layers: Layer[]; packages: RestrictedPattern[] }> = {
  domain: {
    layers: ["application", "infrastructure", "presentation"],
    packages: [PACKAGES.solid, PACKAGES.tauri, PACKAGES.valibot],
  },
  application: {
    layers: ["infrastructure", "presentation"],
    packages: [PACKAGES.solid, PACKAGES.tauri, PACKAGES.valibot],
  },
  infrastructure: { layers: ["presentation"], packages: [PACKAGES.solid] },
  presentation: { layers: ["infrastructure"], packages: [PACKAGES.tauri] },
};

const override = (files: string, patterns: RestrictedPattern[]): BoundaryOverride => ({
  files: [files],
  rules: { "no-restricted-imports": ["error", { patterns }] },
});

const sliceOverride = (slice: string, layer: Layer, slices: string[]): BoundaryOverride => {
  const others = slices.filter((other) => other !== slice);
  const { layers, packages } = FORBIDDEN[layer];

  return override(`src/features/${slice}/${layer}/**`, [
    {
      regex: climbingTo(...layers),
      message: `${layer}/ não importa ${layers.join(", ")}.`,
    },
    ...(others.length > 0
      ? [{ regex: climbingTo(...others), message: "Uma fatia nunca importa outra." }]
      : []),
    ...APP,
    ...packages,
  ]);
};

export const buildBoundaryOverrides = (slices: string[]): BoundaryOverride[] => [
  ...slices.flatMap((slice) => LAYERS.map((layer) => sliceOverride(slice, layer, slices))),
  override("src/shared/**", [
    { regex: climbingTo("features"), message: "shared/ não conhece as fatias." },
    ...APP,
    PACKAGES.solid,
    PACKAGES.tauri,
    PACKAGES.valibot,
  ]),
];
