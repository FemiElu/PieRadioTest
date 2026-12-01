"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DEFAULT_PARTNERSHIP_THEME } from "@/lib/partnerships/schema";
import type { PartnershipContent } from "@/lib/partnerships/schema";

type PartnershipTheme = PartnershipContent["theme"];
type ThemeKey = keyof PartnershipTheme;

type ColorField = { key: ThemeKey; label: string; description: string };

const groups: { title: string; fields: ColorField[] }[] = [
    {
        title: "Brand and buttons",
        fields: [
            { key: "brandColor", label: "Brand color", description: "Highlights and links" },
            { key: "accentColor", label: "Secondary accent", description: "Event tags and closing banner" },
            { key: "ctaBackground", label: "Button background", description: "Primary calls to action" },
            { key: "ctaText", label: "Button text", description: "Text on primary buttons" },
        ],
    },
    {
        title: "Event page",
        fields: [
            { key: "pageBackground", label: "Page section background", description: "Event and waitlist area" },
            { key: "surfaceBackground", label: "Card background", description: "Event cards and social section" },
            { key: "headingColor", label: "Heading color", description: "Headings on light sections" },
            { key: "bodyColor", label: "Body text color", description: "Copy on light sections" },
        ],
    },
    {
        title: "Gallery",
        fields: [
            { key: "galleryBackground", label: "Gallery background", description: "Photo gallery section" },
            { key: "galleryHeadingColor", label: "Gallery heading color", description: "Headings and empty state" },
            { key: "galleryBodyColor", label: "Gallery body text color", description: "Labels and supporting text" },
        ],
    },
];

const fields = groups.flatMap((group) => group.fields);

const palettes: { name: string; theme: PartnershipTheme }[] = [
    { name: "Popeyes", theme: DEFAULT_PARTNERSHIP_THEME },
    {
        name: "Neutral", theme: {
            pageBackground: "#F4F4F2", galleryBackground: "#292524", galleryHeadingColor: "#FFFFFF", galleryBodyColor: "#E7E5E4", surfaceBackground: "#FFFFFF", headingColor: "#202020", bodyColor: "#343434",
            brandColor: "#4B5563", accentColor: "#78716C", ctaBackground: "#292524", ctaText: "#FFFFFF",
        },
    },
    {
        name: "Ocean", theme: {
            pageBackground: "#EFF8FB", galleryBackground: "#102A43", galleryHeadingColor: "#FFFFFF", galleryBodyColor: "#E0F2FE", surfaceBackground: "#FFFFFF", headingColor: "#102A43", bodyColor: "#243B53",
            brandColor: "#087E8B", accentColor: "#145DA0", ctaBackground: "#145DA0", ctaText: "#FFFFFF",
        },
    },
];

function luminance(hex: string): number {
    const channels = hex.slice(1).match(/.{2}/g)?.map((channel) => parseInt(channel, 16) / 255) ?? [0, 0, 0];
    const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground: string, background: string): number {
    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
}

const isHexColor = (value: string): boolean => /^#[\da-fA-F]{6}$/.test(value);

export function PartnershipThemeEditor({ theme, onChange }: {
    theme: PartnershipTheme;
    onChange: (key: ThemeKey, value: string) => void;
}) {
    const safeTheme = Object.fromEntries(fields.map(({ key }) => [key, isHexColor(theme[key]) ? theme[key] : DEFAULT_PARTNERSHIP_THEME[key]])) as PartnershipTheme;
    const contrastChecks: [string, string, string][] = [
        ["Page heading on event background", safeTheme.headingColor, safeTheme.pageBackground],
        ["Body text on event background", safeTheme.bodyColor, safeTheme.pageBackground],
        ["Page heading on cards", safeTheme.headingColor, safeTheme.surfaceBackground],
        ["Body text on cards", safeTheme.bodyColor, safeTheme.surfaceBackground],
        ["Brand highlights on event background", safeTheme.brandColor, safeTheme.pageBackground],
        ["Brand highlights on cards", safeTheme.brandColor, safeTheme.surfaceBackground],
        ["Gallery heading on gallery background", safeTheme.galleryHeadingColor, safeTheme.galleryBackground],
        ["Gallery body text on gallery background", safeTheme.galleryBodyColor, safeTheme.galleryBackground],
        ["Brand highlights on gallery background", safeTheme.brandColor, safeTheme.galleryBackground],
        ["Brand highlight over hero dark overlay (approximate)", safeTheme.brandColor, "#222222"],
        ["Secondary accent on event background", safeTheme.accentColor, safeTheme.pageBackground],
        ["Secondary accent on cards", safeTheme.accentColor, safeTheme.surfaceBackground],
        ["Event tag text on accent background", safeTheme.ctaText, safeTheme.accentColor],
        ["Button text on button background", safeTheme.ctaText, safeTheme.ctaBackground],
        ["Social link hover text on brand background", safeTheme.ctaText, safeTheme.brandColor],
        ["Closing banner text on brand gradient stop", "#FFFFFF", safeTheme.brandColor],
        ["Closing banner text on accent gradient stop", "#FFFFFF", safeTheme.accentColor],
    ];
    const warnings = contrastChecks.filter(([, foreground, background]) => contrastRatio(foreground, background) < 4.5);

    const applyPalette = (palette: PartnershipTheme) => {
        fields.forEach(({ key }) => onChange(key, palette[key]));
    };

    return (
        <div className="space-y-6">
            <div className="space-y-3 border-b border-border/60 pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 id="partnership-palette-presets" className="text-sm font-bold text-[#141827]">Palette presets</h3>
                    <Button type="button" variant="ghost" size="sm" className="px-2 text-zinc-600" onClick={() => applyPalette(DEFAULT_PARTNERSHIP_THEME)}>
                        Reset to Popeyes colors
                    </Button>
                </div>
                <div role="group" aria-labelledby="partnership-palette-presets" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
                    {palettes.map(({ name, theme: palette }) => {
                        const active = fields.every(({ key }) => theme[key].toUpperCase() === palette[key].toUpperCase());
                        return (
                            <Button key={name} type="button" variant="outline" aria-pressed={active} onClick={() => applyPalette(palette)} className="h-auto min-w-0 justify-start gap-2 border-border/70 px-3 py-2 text-left font-semibold aria-pressed:border-primary aria-pressed:bg-primary/5 aria-pressed:text-primary">
                                <span aria-hidden="true" className="flex shrink-0 -space-x-1">
                                    {[palette.brandColor, palette.accentColor, palette.pageBackground].map((color, index) => (
                                        <span key={index} className="h-4 w-4 rounded-full border border-white ring-1 ring-black/10" style={{ backgroundColor: color }} />
                                    ))}
                                </span>
                                {name}
                            </Button>
                        );
                    })}
                </div>
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                <div className="min-w-0 space-y-4">
                    {groups.map(({ title, fields: groupFields }) => (
                        <fieldset key={title} className="min-w-0">
                            <legend className="mb-2 text-sm font-bold text-[#141827]">{title}</legend>
                            <div className="divide-y divide-border/60 rounded-xl border border-border/60 bg-white px-3">
                                {groupFields.map(({ key, label, description }) => {
                                    const id = `partnership-theme-${key}`;
                                    const value = theme[key];
                                    const valid = isHexColor(value);
                                    return (
                                        <div key={key} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-2.5 sm:gap-x-3">
                                            <div className="min-w-0">
                                                <label htmlFor={id} className="block text-sm font-semibold leading-snug text-[#141827]">{label}</label>
                                                <p id={`${id}-description`} className="mt-0.5 text-xs leading-snug text-zinc-600">{description}</p>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <input aria-label={`${label} color picker`} type="color" value={safeTheme[key]} onChange={(event) => onChange(key, event.target.value.toUpperCase())} className="h-10 w-9 shrink-0 cursor-pointer rounded-md border border-input bg-white p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:w-10" />
                                                <Input id={id} value={value} aria-describedby={`${id}-description${valid ? "" : ` ${id}-error`}`} aria-invalid={!valid} onChange={(event) => onChange(key, event.target.value)} placeholder="#FF6A00" autoCapitalize="characters" spellCheck={false} className="w-[5.25rem] shrink-0 px-1.5 text-center font-mono text-xs uppercase aria-invalid:border-red-600 sm:w-24" />
                                            </div>
                                            {!valid && <p id={`${id}-error`} role="alert" className="col-span-2 text-xs text-red-700">Enter a six-digit hex color, such as #FF6A00.</p>}
                                        </div>
                                    );
                                })}
                            </div>
                        </fieldset>
                    ))}
                </div>

                <div className="min-w-0 space-y-4">
                    <div className="space-y-2">
                        <h3 className="text-sm font-bold text-[#141827]">Live preview</h3>
                        <div className="overflow-hidden rounded-xl border border-border/70">
                            <div className="space-y-3 p-4 sm:p-5" style={{ backgroundColor: safeTheme.pageBackground, color: safeTheme.bodyColor }}>
                                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: safeTheme.brandColor }}>Partner showcase</p>
                                <h4 className="text-xl font-black" style={{ color: safeTheme.headingColor }}>Your brand, on the air</h4>
                                <div className="rounded-lg p-3" style={{ backgroundColor: safeTheme.surfaceBackground }}>
                                    <p className="text-xs font-bold uppercase" style={{ color: safeTheme.accentColor }}>Event details</p>
                                    <p className="mt-1 text-sm">Live music · Great company</p>
                                </div>
                                <span className="inline-block rounded-lg px-4 py-2 text-sm font-bold" style={{ backgroundColor: safeTheme.ctaBackground, color: safeTheme.ctaText }}>Example button</span>
                            </div>
                            <div className="border-t border-border/30 p-4 sm:p-5" style={{ backgroundColor: safeTheme.galleryBackground, color: safeTheme.galleryBodyColor }}>
                                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: safeTheme.brandColor }}>Gallery section</p>
                                <h4 className="mt-2 text-lg font-black" style={{ color: safeTheme.galleryHeadingColor }}>A look behind the scenes</h4>
                                <p className="mt-1 text-sm">Photos from the partnership.</p>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <h3 className="text-sm font-bold text-[#141827]">Text contrast</h3>
                        <p className="text-sm text-zinc-600" aria-live="polite">
                            {warnings.length === 0 ? "All checked pairs meet 4.5:1 contrast." : `${warnings.length} ${warnings.length === 1 ? "pair is" : "pairs are"} below 4.5:1 contrast.`}
                        </p>
                        {warnings.length > 0 && (
                            <details className="rounded-xl border border-amber-200 bg-amber-50 px-3 text-sm text-amber-950">
                                <summary className="cursor-pointer py-2 font-semibold">View contrast warnings</summary>
                                <ul className="list-disc space-y-1 pb-3 pl-5">
                                    {warnings.map(([label]) => <li key={label}>{label}</li>)}
                                </ul>
                            </details>
                        )}
                        <p className="text-xs leading-relaxed text-zinc-600">Check the hero photo separately for text readability.</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
