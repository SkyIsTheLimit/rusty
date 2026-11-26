import rustyDark from "../../../../../../assets/rusty-logo-dark.svg?no-inline";
import rustyLight from "../../../../../../assets/rusty-logo-light.svg?no-inline";

export function RustyWordmark({ theme }: { theme: "light" | "dark" }) {
  return (
    <img
      src={theme === "dark" ? rustyDark : rustyLight}
      width={160}
      height={55}
      alt="Rusty"
      className="mb-4 h-auto w-40 max-w-full"
    />
  );
}
