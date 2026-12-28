import {roles, principales} from './fichas.js';
const hojas={
  Temporadas:['Temporada'],
  Ligas:['Temporada','Liga','Logotipo'],
  Equipos:['Temporada','Liga','Equipo','Estadio','Superficie','Largo','Ancho','Escudo'],
  Jugadores:['Temporada','Liga','Equipo','Dorsal','Nombre y apellidos','Nombre deportivo','Año','Lugar de nacimiento','Pie','Principal','Específica','Secundarias','Procedencia','Foto','ID jugador']
};
const pies=['Derecho','Izquierdo','Ambidiestro'];
let carga;
export function bibliotecas(){
  return carga??=Promise.all(['exceljs/dist/exceljs.min.js','fflate/umd/index.js'].map(src=>new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.src='./vendor/'+src;
    s.onload=resolve;
    s.onerror=()=>reject(Error('No se pudo cargar el lector de archivos.'));
    document.head.append(s);
  })));
}
function encabezado(row) {
  row.height=26;
  row.eachCell(c=>{
    c.font={name:'Helvetica Neue',size:10,bold:true,color:{argb:'FFFFFFFF'}};
    c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF165B49'}};
    c.alignment={vertical:'middle',indent:1};
  });
}
export async function exportar(catalogo,jugadores,seleccion,nivel) {
  await bibliotecas();
  const libro=new ExcelJS.Workbook();
  const guia=libro.addWorksheet('Instrucciones');
  guia.getColumn(1).width=112;
  for(const frase of [
    'ANÁLISIS DE RIVAL     /     CATÁLOGO DEPORTIVO',
    'Importación de plantillas',
    '1. Escribe una temporada como 2025/26. Usa los mismos nombres de liga y equipo en todas las hojas.',
    '2. Para un equipo existente basta con rellenar Jugadores. Para otros equipos añade las filas de sus hojas.',
    '3. Introduce una fila por jugador con temporada, liga, equipo, nombre completo y posición principal.',
    '4. Deja vacío el dorsal desconocido. Introduce el año con cuatro cifras. Separa las secundarias con comas.',
    '5. Usa los códigos de Listas o escribe un texto personalizado en Específica.',
    '6. Conserva el ID al editar. Deja el ID vacío para un alta. Una celda vacía conserva el dato anterior.',
    '7. Nombra cada foto Equipo_Dorsal, por ejemplo SD Lenense_10.jpeg. Deja Foto vacía para asociarla automáticamente.',
    '8. Sin dorsal, escribe SD Lenense_XX1 en Foto y adjunta SD Lenense_XX1.png. Usa una referencia única por fila.',
    '9. Las imágenes se adjuntan por separado. El libro no incluye archivos de imagen ni observaciones privadas.',
    '10. Usa valores sin fórmulas. Revisa las coincidencias y confirma los cambios en la aplicación.'
  ]){
    const row=guia.addRow([frase]);
    row.height=35;
    row.getCell(1).alignment={vertical:'middle',wrapText:true,indent:1};
    row.getCell(1).font={name:'Helvetica Neue',size:row.number===2?14:10,bold:row.number===2,color:{argb:'FF17372E'}};
    if(row.number%2===0) row.getCell(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEAF3EF'}};
  }
  encabezado(guia.getRow(1));
  const tabs={};
  for(const [nombre,cols] of Object.entries(hojas)){
    const h=tabs[nombre]=libro.addWorksheet(nombre,{views:[{state:'frozen',ySplit:1,xSplit:nombre==='Jugadores'?3:0}]});
    encabezado(h.addRow(cols));
    cols.forEach((v,i)=>{
      const col=h.getColumn(i+1);
      col.width=['ID jugador','Foto'].includes(v)?46:['Dorsal','Año','Principal','Largo','Ancho'].includes(v)?15:Math.max(23,v.length+14);
      col.numFmt=['Dorsal','Año','Largo','Ancho'].includes(v)?'General':'@';
    });
    h.autoFilter={from:{row:1,column:1},to:{row:1,column:cols.length}};
  }
  function lista(hoja,col,valores,libre=false){
    tabs[hoja].dataValidations.add(col+'2:'+col+'5001',{type:'list',allowBlank:true,formulae:['"'+valores.join(',')+'"'],showErrorMessage:!libre,error:'Selecciona un valor de la lista.'});
  }
  lista('Equipos','E',['natural','sintetica']);
  lista('Jugadores','I',pies);
  lista('Jugadores','J',principales);
  lista('Jugadores','K',Object.keys(roles),true);
  const dic=libro.addWorksheet('Listas');
  encabezado(dic.addRow(['Código','Posición específica','Principal','Pie']));
  [16,36,18,22].forEach((w,i)=>dic.getColumn(i+1).width=w);
  Object.entries(roles).forEach(([k,v],i)=>dic.addRow([k,v,principales[i],pies[i]]));
  const porEquipo=new Map();
  for(const j of jugadores) for(const p of j.plantillas){
    if(!porEquipo.has(p.equipo_id)) porEquipo.set(p.equipo_id,[]);
    porEquipo.get(p.equipo_id).push([j,p]);
  }
  if(nivel) for(const t of catalogo.filter(t=>t.id===seleccion[0])){
    tabs.Temporadas.addRow([t.nombre]);
    for(const l of t.ligas.filter(l=>nivel===1||l.id===seleccion[1])){
      tabs.Ligas.addRow([t.nombre,l.nombre]);
      for(const e of l.equipos.filter(e=>nivel!==3||e.id===seleccion[2])){
        const base=[t.nombre,l.nombre,e.nombre];
        tabs.Equipos.addRow([...base,e.estadio,e.superficie,e.largo,e.ancho]);
        for(const [j,p] of porEquipo.get(e.id)||[]) tabs.Jugadores.addRow([...base,p.dorsal,j.nombre,j.nombre_deportivo,j.anio_nacimiento,j.lugar_nacimiento,j.pie_dominante,p.posicion_principal,j.posicion_especifica,j.secundarias?.join(', '),p.procedencia,null,j.id]);
      }
    }
  }
  const bytes=await libro.xlsx.writeBuffer();
  const enlace=document.createElement('a');
  enlace.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  enlace.download=['Plantilla','Temporada','Liga','Equipo'][nivel]+'-analisis.xlsx';
  enlace.click();
  setTimeout(()=>URL.revokeObjectURL(enlace.href),60000);
}

export async function leerArchivos(files){
  await bibliotecas();
  const entradas=[];
  for(const f of files){
    if(/\.zip$/i.test(f.name)){
      if(f.size>256*1024*1024) throw Error('Divide el ZIP en archivos de hasta 256 MB.');
      let total=0;
      const zip=fflate.unzipSync(new Uint8Array(await f.arrayBuffer()),{filter:item=>{
        if(!/\.(xlsx|png|jpe?g|webp)$/i.test(item.name)||item.name.includes('__MACOSX')) return false;
        total+=item.originalSize;
        if(total>320*1024*1024) throw Error('El ZIP descomprimido supera 320 MB. Divide el lote.');
        return true;
      }});
      for(const [ruta,bytes] of Object.entries(zip)){
        const ext=ruta.split('.').pop().toLowerCase().replace(/^jpg$/,'jpeg');
        entradas.push({ruta,file:new File([bytes],ruta.split('/').pop(),{type:'image/'+ext})});
      }
    } else entradas.push({ruta:f.webkitRelativePath||f.name,file:f});
  }
  const libros=entradas.filter(e=>/\.xlsx$/i.test(e.ruta)&&!e.file.name.startsWith('~$'));
  if(libros.length!==1) throw Error('Selecciona exactamente un libro .xlsx, suelto o dentro del ZIP o carpeta.');
  const libro=new ExcelJS.Workbook();
  await libro.xlsx.load(await libros[0].file.arrayBuffer());
  const datos={};
  for(const [nombre,columnas] of Object.entries(hojas)){
    datos[nombre]=[];
    const h=libro.getWorksheet(nombre);
    if(!h) continue;
    const titulos=h.getRow(1).values;
    if(columnas.some((c,i)=>titulos[i+1]!==c)) throw Error('Revisa las columnas de '+nombre+'. Utiliza la plantilla descargada.');
    h.eachRow((row,n)=>{
      if(n===1) return;
      const valores=columnas.map((col,i)=>{
        const v=row.getCell(i+1).value;
        if(v!=null && !['string','number'].includes(typeof v)) throw Error(nombre+' · fila '+n+' · '+col+' requiere un valor simple.');
        return String(v??'').trim();
      });
      if(valores.some(Boolean)) datos[nombre].push({n,valores});
    });
  }
  if(!Object.values(datos).some(rows=>rows.length)) throw Error('El libro no contiene filas de datos reconocibles.');
  return {datos,imagenes:entradas.filter(e=>/\.(png|jpe?g|webp)$/i.test(e.ruta))};
}
