// The production icon, as GitHub shows the FIDARYN Code app, whatever this build's channel.
import appIconUrl from "../../../../assets/prod/fidaryn-black-web-apple-touch-180.png";

export function FidarynAppIcon(props: { readonly className?: string }) {
  return <img src={appIconUrl} alt="" className={props.className} />;
}
