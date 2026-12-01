import type { CreatePartnershipInput } from "./schema";

export function getPartnershipOrganizations({ brand_name, content }: Pick<CreatePartnershipInput, "brand_name" | "content">) {
    const first = { name: brand_name, logo: content.hero.partnerLogo };
    const second = content.hero.secondPartner;
    return second ? [first, second] : [first];
}
