import type { Metadata } from 'next';
import { ServicesInteractive } from '@/components/services/ServicesInteractive';
import { PAGE_TITLE_CLASS, PAGE_TITLE_STYLE, PAGE_TOP_PAD } from '@/components/pageTitle';

export const metadata: Metadata = {
  title: 'Szolgáltatások',
  description:
    'Látványtervezés, építészeti tervezés, belsőépítészet, valamint fotó- és videográfia — négy szolgáltatáscsoport egy stúdióból.',
};

export default function ServicesPage() {
  return (
    // Black page with the SERVICES title over four card rows, per the
    // `servicepage.jpg` reference.
    // On a phone SERVICES has the same 38px of air above it (under the top
    // bar) as below it (to LÁTVÁNYTERVEZÉS): 76px of padding and a 33px
    // margin, measured to the ink, not the boxes.
    <section className={`min-h-dvh px-5 pb-24 text-white sm:px-8 ${PAGE_TOP_PAD} max-sm:pt-[76px]`}>
      <div className="mx-auto max-w-shell">
        <h1 style={PAGE_TITLE_STYLE} // On a phone SERVICES spans two thirds of the screen: Bebas sets it
          // 2.91 times as wide as its font size, and 66.7vw / 2.91 = 22.9vw.
          className={`${PAGE_TITLE_CLASS} mb-[33px] max-sm:text-[22.9vw] sm:mb-14`}>
          Services
        </h1>

        <ServicesInteractive />
      </div>
    </section>
  );
}
