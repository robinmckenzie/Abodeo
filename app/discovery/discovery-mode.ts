// PROTOTYPE, throwaway. Whether this tab is in the discovery tutorial, which
// keeps its own practice data apart from the real projects and people, and is
// always signed out.
export const discoveryFlag = "abodeo-discovery";
export const discoveryStateKey = "abodeo-discovery-state";
export const discoveryKeyPrefix = "abodeo-discovery-";

export function isDiscovering() {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(discoveryFlag) === "1";
  } catch {
    return false;
  }
}

// Also the start page, which is not yet in the tutorial.
export function isDiscoveryPage() {
  return (
    isDiscovering() ||
    (typeof window !== "undefined" && window.location.pathname === "/discover")
  );
}

// Before the page first appears, so that nothing shows before its fog.
export const discoveryScript = `try{
if(sessionStorage.getItem("${discoveryFlag}")==="1"){
var d=document.documentElement;d.setAttribute("data-discovery","");
var s=JSON.parse(sessionStorage.getItem("${discoveryStateKey}")||"{}");
d.setAttribute("data-known",(s.known||[]).join(" "));
d.style.setProperty("--mist",s.mist===undefined?1:s.mist)}
}catch(e){}`;
