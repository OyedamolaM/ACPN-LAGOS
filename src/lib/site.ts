// Replace the placeholders with real names, words and photos.
export const pic = (seed: string, w = 800, h = 600) => `https://picsum.photos/seed/${seed}/${w}/${h}`;
export const register2027 = "/member/events";
export const cec2027 = {
  title: "Innovate, Lead, Grow",
  theme: "Building a Profitable and Patient-Centred Pharmacy in a Digital Age",
  dates: "March 16-18, 2027",
  venue: "10 Degrees Events Centre, Oregun, Lagos",
  registrationHref: register2027,
};
export const chairman = { name: "Pharm. Ajayi Tolulope", title: "Chairman, ACPN Lagos State", photo: "/images/chairman.jpg",
  message: "The Chairman’s welcome message goes here." };
// SAMPLE names and contacts: replace all of these before going live (the chairman's name is real).
export const executives = [
  ["Chairman", "Pharm. Ajayi Tolulope"], ["Vice Chairman", "Pharm. Charles Oyeniyi"], ["Secretary", "Pharm. Mosunmola Dosumu"],
  ["Assistant Secretary", "Pharm. Mojisola Aladesanmi"], ["Treasurer", "Pharm. Ezewanne Chukwudi"], ["Financial Secretary", "Pharm. Olufunminniyi Isaac"],
  ["Public Relations Officer", "Pharm. Imade Roy-Ekekwe"], ["Editor-in-Chief", "Chioma Omattah"], ["Immediate Past Chairman", "Pharm. Ekhator Lawrence"]
].map(([role, name], i) => ({ role, name, photo: role === "Chairman" ? "/images/chairman.jpg" : pic(`exco${i}`, 500, 500) }));
export const contact = { address: "12 Sample Street, Ikeja, Lagos", phone: "+234 800 000 0000", email: "secretariat@example.com" };
export const photo = (id: string) => `/images/cec-2026/DSC_${id}.jpg`;
export const gallery = ["0975", "0354", "0515", "0908", "0075", "0397", "0439", "0510", "0948", "0906", "0205", "0523", "0992", "0994", "0920", "0926", "0932", "0972", "0929"]
  .map((id, i) => ({ src: photo(id), alt: `CEC 2026 photo ${i + 1}` }));
