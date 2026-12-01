import type { PartnershipContent } from "./schema";

export type PartnershipOptions = NonNullable<PartnershipContent["options"]>;

const legacyOptions: PartnershipOptions = { waitlist: "open", pressRelease: true, radioShow: true };

export function getPartnershipOptions(content: PartnershipContent): PartnershipOptions {
    return content.options ?? legacyOptions;
}
