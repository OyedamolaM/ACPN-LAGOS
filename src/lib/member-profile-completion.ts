type ProfileCompletionFields = {
  first_name?: string | null;
  surname?: string | null;
  member_class?: string | null;
  gender?: string | null;
  date_of_birth?: string | null;
  graduation_year?: number | string | null;
  graduation_school?: string | null;
  pcn_number?: string | null;
  whatsapp_phone?: string | null;
  premise_name?: string | null;
  premise_address?: string | null;
  office_phone?: string | null;
  company_email?: string | null;
  zone?: string | null;
  lga?: string | null;
  lcda?: string | null;
  practice_type?: string | null;
  practice_role?: string | null;
  has_emblem?: boolean | null;
  zone_position?: string | null;
  zone_position_other?: string | null;
};

export function isMemberProfileComplete(profile: ProfileCompletionFields) {
  const requiredText = [
    profile.first_name, profile.surname, profile.member_class, profile.gender, profile.date_of_birth, profile.graduation_year,
    profile.graduation_school, profile.pcn_number, profile.whatsapp_phone,
    profile.premise_name, profile.premise_address, profile.office_phone, profile.company_email,
    profile.zone, profile.lga, profile.lcda, profile.practice_type, profile.practice_role,
  ];
  return requiredText.every(value => value !== null && value !== undefined && String(value).trim() !== "")
    && profile.has_emblem !== null && profile.has_emblem !== undefined
    && (profile.zone_position !== "other" || Boolean(profile.zone_position_other?.trim()));
}
