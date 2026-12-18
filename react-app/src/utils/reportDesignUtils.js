function channel(hex) {
  const value=parseInt(hex,16)/255;
  return value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4;
}
function luminance(hex) {
  const clean=String(hex||'').replace('#','');
  if(!/^[0-9a-fA-F]{6}$/.test(clean))return 0;
  return 0.2126*channel(clean.slice(0,2))+0.7152*channel(clean.slice(2,4))+0.0722*channel(clean.slice(4,6));
}
export function contrastRatio(foreground,background) {
  const a=luminance(foreground),b=luminance(background);
  return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
}
export function hasAccessibleContrast(foreground,background,minimum=4.5) {
  return contrastRatio(foreground,background)>=minimum;
}
