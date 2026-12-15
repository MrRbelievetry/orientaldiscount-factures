import * as pdfjs from './vendor/pdf.mjs';

// Compare the same PDF glyph paths on both documents. Browser font rasterizers
// can hint identical embedded fonts differently on different platforms.
export function compareRaster(old, fresh, width, height, region, pageHeight, scale) {
  if(old.length!==fresh.length || old.length!==width*height*4)
    throw new Error('Le format visuel du document a changé.');
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(region && x/scale>=region.left-3 && x/scale<=region.right+3 &&
      y/scale>=pageHeight-region.top-3 && y/scale<=pageHeight-region.bottom+3)continue;
    const p=(y*width+x)*4;
    if(old[p]!==fresh[p]||old[p+1]!==fresh[p+1]||old[p+2]!==fresh[p+2]||old[p+3]!==fresh[p+3])
      throw new Error('Le contrôle visuel a détecté une différence hors de l’adresse. Le téléchargement est bloqué.');
  }
}

export async function verifyRendering(original, modified, info, preview) {
  const docs=[];
  try {
    for(const bytes of [original,modified]){
      const task=pdfjs.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:false,disableFontFace:true,standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href});
      docs.push(await task.promise);
    }
    if(docs[0].numPages!==docs[1].numPages)throw new Error('Le nombre de pages a changé.');
    for(let n=1;n<=docs[0].numPages;n++){
      const canvases=[];
      for(const doc of docs){
        const page=await doc.getPage(n),view=page.getViewport({scale:1.5});
        const canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
        await page.render({canvasContext:canvas.getContext('2d',{willReadFrequently:true}),viewport:view}).promise;
        canvases.push(canvas);
      }
      const [a,b]=canvases;
      if(a.width!==b.width||a.height!==b.height)throw new Error('Le format visuel du document a changé.');
      const old=a.getContext('2d').getImageData(0,0,a.width,a.height).data;
      const fresh=b.getContext('2d').getImageData(0,0,b.width,b.height).data;
      compareRaster(old,fresh,a.width,a.height,n===info.page+1?info.zone.region:null,info.pages[n-1].height,1.5);
      if(n===info.page+1){preview.width=b.width;preview.height=b.height;preview.getContext('2d').drawImage(b,0,0);}
      a.width=0;b.width=0;
    }
  }finally{await Promise.all(docs.map(d=>d.destroy()));}
}
