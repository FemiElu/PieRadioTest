import type { CreatePartnershipInput } from "./schema";

export function getPartnershipOrganizations({ brand_name, content }: Pick<CreatePartnershipInput, "brand_name" | "content">) {
    const first = { name: brand_name, logo: content.hero.partnerLogo };
    const organizations = [first];
    if (content.hero.secondPartner) organizations.push(content.hero.secondPartner);
    if (content.hero.thirdPartner) organizations.push(content.hero.thirdPartner);
    return organizations;
}
