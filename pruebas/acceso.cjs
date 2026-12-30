// Con node local.cjs en marcha y playwright-core disponible. No usa cuentas reales.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({channel:'msedge',headless:true});
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(4500);
    const user = {id:'12345678-1111-2222-3333-444444444444',email:'demo@example.invalid'};
    let rol = 'administrador', activo = true, error = true, lecturas = 0;
    let guardado, conflicto=false, leerPlantilla=0;
    const archivos = new Map(), emblemas = new Set();
    let falloLimpieza=false;
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
    p.on('pageerror', e => console.error(e.message));
    await p.route('https://*.supabase.co/**', route => {
      const path = new URL(route.request().url()).pathname;
      const send = (json,status=200) => route.fulfill({json,status,headers:{'access-control-allow-origin':'*'}});
      if(path.includes('/object/list/adjuntos-informes')){
        const {prefix,limit,offset}=route.request().postDataJSON();
        const entradas=new Map();
        for(const ruta of archivos.keys()){
          if(!ruta.startsWith(prefix+'/'))continue;
          const [name,resto]=ruta.slice(prefix.length+1).split('/');
          entradas.set(name,{name,id:resto?null:ruta});
        }
        return send([...entradas.values()].slice(offset,offset+limit));
      }
      if(path.includes('/adjuntos-informes')){
        const metodo=route.request().method();
        const ruta=path.split('/adjuntos-informes/')[1];
        if(metodo==='POST'){
          const cuerpo=route.request().postDataBuffer();
          const inicio=cuerpo.indexOf('RIFF');
          assert(inicio>=0&&cuerpo.toString('ascii',inicio+8,inicio+12)==='WEBP');
          archivos.set(ruta,cuerpo.subarray(inicio,inicio+8+cuerpo.readUInt32LE(inicio+4)));
          return send({Key:ruta});
        }
        if(metodo==='DELETE'){
          if(falloLimpieza)return send({message:'Fallo de prueba'},503);
          for(const imagen of route.request().postDataJSON().prefixes)archivos.delete(imagen);
          return send([]);
        }
        if(!archivos.has(ruta))return send({},404);
        return route.fulfill({contentType:'image/webp',body:archivos.get(ruta)});
      }
      if(path.endsWith('/informes')){
        const metodo=route.request().method();
        if(metodo==='DELETE'){
          assert.equal(rol,'administrador');
          assert.equal(guardado.version_formato,3);
          assert(![...archivos.keys()].some(ruta=>ruta.startsWith(guardado.id+'/')));
          const id=guardado.id;
          guardado=null;
          return send([{id}]);
        }
        if(metodo==='POST'||metodo==='PATCH'){
          const datos=route.request().postDataJSON();
          assert(!JSON.stringify(datos).includes('blob:'));
          if(metodo==='PATCH'){
            assert(new URL(route.request().url()).searchParams.has('updated_at'));
            if(conflicto)return send([]);
          }
          guardado={...guardado,...datos,id:datos.id||guardado?.id||'informe',autor_id:user.id,updated_at:new Date().toISOString()};
          return send([guardado]);
        }
        if(new URL(route.request().url()).searchParams.has('id'))return send(guardado);
        return send(guardado?[guardado]:[]);
      }
      if (path.endsWith('/token')) return error ? send({code:400,error_code:'invalid_credentials',msg:'Invalid login credentials'},400)
        : send({user,access_token:'simulado',refresh_token:'prueba',token_type:'bearer',expires_in:3600});
      if (path.endsWith('/user')) return send(user);
      if (path.endsWith('/logout')) return send({});
      if (path.endsWith('/perfiles')) return send([{nombre:'Demo',rol,activo}]);
      if(path.endsWith('/temporadas')&&new URL(route.request().url()).searchParams.get('select')?.includes('ligas('))
        return send([{id:'t',nombre:'2026/27',ligas:[
          {id:'l',nombre:'1ª Asturfútbol',equipos:[{id:'e',nombre:'Equipo de prueba',escudo_path:'equipos/rival.png'}]},
          {id:'otra',nombre:'Otra categoría',logo_path:'ligas/comp.png',equipos:[
            {id:'propio',nombre:'Club local',escudo_path:'equipos/propio.png'},{id:'otro',nombre:'Otro rival'}
          ]}
        ]}]);
      if(path.endsWith('/plantillas')){
        leerPlantilla++;
        return send(['uno','dos','tres'].map((id,i)=>({
          dorsal:null,posicion_principal:'SC',jugadores:{id,nombre:'Jugador '+id,foto_path:i===2?null:'foto.png'}
        })));
      }
      if(path.endsWith('/foto.png'))return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')});
      if(/\/(equipos|ligas)\/[^/]+\.png$/.test(path)){
        emblemas.add(path.split('/').at(-1));
        return route.fulfill({contentType:'image/png',body:png});
      }
      if (path.endsWith('/ligas')) return send(rol==='usuario' ? [{equipos:[{nombre:'Atlético Miravalle'},{nombre:'FC Liga'}]}] : []);
      lecturas++;
      return send([]);
    });
    const base=process.argv[2] || 'http://127.0.0.1:5844/';
    await p.goto(base+'index.html');
    await p.waitForSelector('#login');
    assert(!await p.locator('#app').count());
    const login = async () => {
      await p.fill('#correo',user.email);
      await p.fill('#clave','solo-simulacion');
      await p.click('#entrar');
    };
    await login();
    await p.getByText('Revisa el correo y la contraseña.').waitFor();
    error = false;
    for (const width of [1280,795,360]) {
      await p.setViewportSize({width,height:800});
      await login();
      await p.locator('.partido-editor .pitch').first().waitFor();
      assert.equal(await p.textContent('#cuenta'),width===1280?'Demo · Administrador':'Demo · Usuario');
      if (process.env.PRUEBA_CATALOGO) await require('./catalogo.cjs')(p,width);
      if (process.env.PRUEBA_EXCEL && width===1280) await require('./excel.cjs')(p);
      if (process.env.PRUEBA_PDF) {
        await p.click('#pdf');
        const descarga=p.waitForEvent('download',{timeout:12000});
        await p.click('#rapido');
        const pdf=await descarga;
        assert.equal(pdf.suggestedFilename(),'2026-27_J12_Atletico-Miravalle.pdf');
        await pdf.saveAs(process.env.PRUEBA_PDF+'/'+width+'.pdf');
        await p.click('#ajustes');
        for(const c of await p.locator('#pdf-opciones fieldset input:not([value=partidos])').all()) await c.uncheck();
        const parcial=p.waitForEvent('download');
        await p.click('#avanzado');
        await (await parcial).saveAs(process.env.PRUEBA_PDF+'/partidos-'+width+'.pdf');
        if (width===795) {
          const sintetico=await p.evaluate(async()=>{
            const {cargarInforme}=await import('./datos.js?v=3');
            const {crearPDF}=await import('./exportacion/pdf.js');
            const d=await cargarInforme();
            const canvas=document.createElement('canvas');
            canvas.width=300;canvas.height=120;
            const g=canvas.getContext('2d');
            g.fillStyle='#14644d';g.fillRect(0,0,300,120);
            const foto=canvas.toDataURL();
            d.plantilla[0].foto=foto;
            d.tactica[0].bloques[0].imagen=foto;
            d.propuesta[0].bloques[0].comentarios='Prueba de paginación. '.repeat(500);
            const blob=await crearPDF(d,['once','analisis','propuesta'],{propio:foto});
            return blob.size;
          });
          assert(sintetico>10000);
        }
        await p.click('#cerrar-pdf');
      }
      const partidos = p.locator('.partido strong');
      assert.deepEqual(await partidos.allTextContents(),['Atlético Miravalle - Deportivo Valle Azul','Unión Monteverde - Atlético Miravalle']);
      await p.getByText('Añadir partido',{exact:true}).click();
      await p.getByLabel('Campograma inicial',{exact:true}).selectOption('');
      await p.getByRole('button',{name:'Crear partido'}).click();
      const rival=p.locator('.contrario select');
      if (rol==='usuario') await rival.locator('option[value="FC Liga"]').waitFor({state:'attached'});
      const lista=await rival.locator('option').allTextContents();
      assert(!lista.includes('Atlético Miravalle'));
      assert.equal(lista.at(-1),'Equipo nuevo');
      await rival.selectOption(rol==='usuario'?'FC Liga':'CD Puerto Claro');
      await rival.selectOption({label:'Equipo nuevo'});
      await p.getByLabel('Nombre del equipo nuevo').fill('Navarro');
      await p.getByLabel('Condición',{exact:true}).selectOption('Visitante');
      assert.equal(await partidos.last().textContent(),'Navarro - Atlético Miravalle');
      await p.getByText('Datos generales',{exact:true}).click();
      await p.getByLabel('Equipo rival analizado',{exact:true}).fill('FC Demo');
      assert.equal(await partidos.first().textContent(),'FC Demo - Deportivo Valle Azul');
      assert.equal(await partidos.last().textContent(),'Navarro - FC Demo');
      await p.getByLabel('Equipo rival analizado',{exact:true}).fill('Atlético Miravalle');
      await partidos.first().click();
      await partidos.last().click();
      assert.equal(await p.getByLabel('Nombre del equipo nuevo').inputValue(),'Navarro');
      await p.locator('#analisis-2 summary').click();
      await p.locator('#analisis-2 .complemento').click();
      await p.locator('#plan-0 textarea').first().fill('Ataque de prueba');
      assert.notEqual(await p.locator('#analisis-0 textarea').first().inputValue(),'Ataque de prueba');
      for (const chapter of ['Análisis táctico','Propuesta de partido']) {
        const section=p.locator('section.tactica[aria-label="'+chapter+'"]');
        assert.equal(await section.locator('summary').count(),5);
        assert.equal(await section.locator('.bloque').count(),17);
      }
      await p.click('#preview');
      assert.equal(await p.locator('.informe-partido h2').last().textContent(),'Navarro - Atlético Miravalle');
      await p.getByText('Ataque de prueba',{exact:true}).waitFor();
      await p.waitForSelector('#preview[aria-pressed=true]');
      await p.click('#edit');
      await partidos.first().click();
      await p.locator('.partido-editor .pitch').first().waitFor();
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.reload();
      await p.locator('.partido-editor .pitch').first().waitFor();
      await p.getByLabel('Club propio para el nuevo informe').selectOption('propio');
      assert.equal(await p.getByLabel('Liga del rival',{exact:true}).inputValue(),'otra');
      assert.deepEqual(await p.getByLabel('Equipo que vas a analizar').locator('option[value]:not([value=""])').allTextContents(),['Otro rival']);
      await p.getByLabel('Liga del rival',{exact:true}).selectOption('l');
      await p.getByLabel('Equipo que vas a analizar').selectOption('e');
      await p.click('#elegir-rival button');
      await p.getByText(/3 jugadores · 2 fotos/).waitFor();
      const jugador=p.getByLabel('Jugador',{exact:true});
      await jugador.selectOption('uno');
      await p.getByLabel('Puesto',{exact:true}).selectOption('1');
      await jugador.selectOption('dos');
      if(width===1280){
        await p.getByRole('button',{name:'Duplicar campograma'}).click();
        await p.getByLabel('Jugador',{exact:true}).selectOption('tres');
        await p.getByText('Añadir partido',{exact:true}).click();
        await p.getByLabel('Campograma inicial',{exact:true}).selectOption({index:1});
        await p.getByRole('button',{name:'Crear partido'}).click();
        assert.equal(await p.getByLabel('Jugador',{exact:true}).inputValue(),'tres');
        await p.getByLabel('Jugador',{exact:true}).selectOption('dos');
        await p.locator('.partido').first().click();
        await p.getByLabel('Campograma activo',{exact:true}).selectOption({index:1});
        assert.equal(await p.getByLabel('Jugador',{exact:true}).inputValue(),'tres');
        await p.locator('.partido').last().click();
        assert.equal(await p.getByLabel('Jugador',{exact:true}).inputValue(),'dos');
        await p.locator('.prevista summary').click();
        await p.getByLabel('Copiar de un partido',{exact:true}).selectOption({index:2});
        await p.getByRole('button',{name:'Copiar alineación',exact:true}).click();
        assert.equal(await p.getByLabel('Jugador previsto',{exact:true}).inputValue(),'tres');
        await p.getByLabel('Jugador previsto',{exact:true}).selectOption('uno');
        await p.getByLabel('Copiar de un partido',{exact:true}).selectOption({index:2});
        p.once('dialog',d=>d.dismiss());
        await p.getByRole('button',{name:'Copiar alineación',exact:true}).click();
        assert.equal(await p.getByLabel('Jugador previsto',{exact:true}).inputValue(),'uno');
        await p.locator('.partido').first().click();
      }
      assert.equal(await p.locator('.partido-editor .pitch img').count(),2);
      assert.equal(await p.locator('#fotos-pdf input').count(),3);
      assert.equal(await p.locator('#pdf-opciones fieldset input').count(),8);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.click('#pdf');
      const pdfReal=p.waitForEvent('download',{timeout:12000});
      await p.click('#rapido');
      assert.match((await pdfReal).suggestedFilename(),/Equipo-de-prueba/);
      await p.click('#cerrar-pdf');
      await p.click('#guardar-informe');
      await p.getByLabel('Jornada del encuentro',{exact:true}).fill('12');
      assert.equal(await p.getByLabel('Club propio',{exact:true}).inputValue(),'propio');
      await p.getByLabel('Competición del encuentro',{exact:true}).selectOption('otra');
      const fase=p.locator('#plan-0');
      await fase.locator('summary').click();
      await fase.getByRole('button',{name:'Añadir subapartado'}).click();
      const apartado=fase.locator('.bloque').last();
      await apartado.getByLabel('Título del apartado').fill('Repliegue de prueba');
      await apartado.getByLabel('Explicación').fill('Prueba solo para este informe.');
      await fase.getByRole('button',{name:'Añadir subapartado'}).click();
      await fase.locator('.bloque').last().getByRole('button',{name:'Eliminar subapartado'}).click();
      const galeria=p.locator('#analisis-0 .imagen-tactica').first();
      await p.locator('#analisis-0 summary').click();
      const entrada=galeria.locator('input[type=file]');
      await entrada.setInputFiles({name:'captura.png',mimeType:'image/png',buffer:png});
      await galeria.locator('figure').first().waitFor();
      for(const tipo of ['paste','drop']){
        await galeria.locator('.carga-adjunto').evaluate((zona,{bytes,tipo})=>{
          const datos=new DataTransfer();
          datos.items.add(new File([new Uint8Array(bytes)],'captura.png',{type:'image/png'}));
          zona.dispatchEvent(tipo==='paste'
            ?new ClipboardEvent(tipo,{bubbles:true,cancelable:true,clipboardData:datos})
            :new DragEvent(tipo,{bubbles:true,cancelable:true,dataTransfer:datos}));
        },{bytes:[...png],tipo});
        await galeria.getByRole('button',{name:'Pegar imagen'}).evaluate(boton=>new Promise(resolve=>{
          if(!boton.disabled)return resolve();
          const observador=new MutationObserver(()=>{
            if(!boton.disabled){observador.disconnect();resolve();}
          });
          observador.observe(boton,{attributes:true});
        }));
      }
      assert.equal(await galeria.locator('figure').count(),3);
      if(width===1280){
        await p.evaluate(bytes=>{
          const archivo=new Blob([new Uint8Array(bytes)],{type:'image/png'});
          Object.defineProperty(navigator.clipboard,'read',{
            configurable:true,value:async()=>[{types:['image/png'],getType:async()=>archivo}]
          });
        },[...png]);
        await galeria.getByRole('button',{name:'Pegar imagen'}).click();
        await galeria.locator('figure').nth(3).waitFor();
        await galeria.getByRole('button',{name:'Quitar imagen'}).last().click();
      }
      await galeria.getByLabel('Pie de imagen (opcional)').nth(1).fill('Presión tras pérdida');
      await galeria.locator('figure').nth(1).getByRole('button',{name:'Subir'}).click();
      await galeria.getByLabel('Imágenes por fila en el PDF').selectOption('2');
      await galeria.getByRole('button',{name:'Ampliar imagen 1'}).click();
      await p.locator('.visor-adjunto[open]').getByText('Presión tras pérdida').waitFor();
      await p.keyboard.press('Escape');
      await p.click('#guardar-informe');
      await p.getByText(/^Guardado en Supabase/).waitFor();
      const bloque=guardado.contenido.tactica[0].bloques[0];
      assert.equal(guardado.version_formato,2);
      assert.equal(guardado.contenido.club,'Club local');
      assert.equal(guardado.contenido.competicion.logo,'ligas/comp.png');
      assert.equal(guardado.contenido.propuesta[0].bloques.at(-1).titulo,'Repliegue de prueba');
      assert.equal(bloque.imagenesPorFila,2);
      assert.equal(bloque.imagenes[0].pie,'Presión tras pérdida');
      assert.equal(new Set(bloque.imagenes.map(i=>i.ruta)).size,3);
      assert(bloque.imagenes.every(i=>i.ruta.startsWith(guardado.id+'/')&&!i.src&&!i.archivo));
      const [retirada]=bloque.imagenes.slice(-1);
      assert.equal(guardado.contenido.plantilla[0].ruta,'foto.png');
      assert.equal(guardado.contenido.partidos[0].campos[0].puestos[1].jugador.id,'dos');
      const consultas=leerPlantilla;
      await p.reload();
      await p.waitForFunction(()=>document.querySelector('[name=club]').value==='propio');
      await p.getByRole('button',{name:'Informes guardados',exact:true}).click();
      await p.locator('#lista-informes .abrir-informe-guardado').waitFor();
      assert.equal(await p.locator('.eliminar-informe').count(),rol==='administrador'?1:0);
      await p.locator('#lista-informes .abrir-informe-guardado').click();
      await p.getByRole('heading',{name:'Informe de rival · Equipo de prueba',exact:true}).waitFor();
      assert.equal(leerPlantilla,consultas);
      assert.equal(await p.locator('.partido-editor .pitch img').count(),2);
      await p.locator('#analisis-0 summary').click();
      assert.equal(await galeria.locator('img').count(),3);
      assert.equal(await galeria.getByLabel('Pie de imagen (opcional)').first().inputValue(),'Presión tras pérdida');
      await p.click('#pdf');
      const conAdjuntos=p.waitForEvent('download',{timeout:12000});
      await p.click('#rapido');
      await conAdjuntos;
      assert.deepEqual([...emblemas].sort(),['comp.png','propio.png','rival.png']);
      await p.click('#cerrar-pdf');
      await galeria.getByRole('button',{name:'Quitar imagen'}).last().click();
      await p.click('#guardar-informe');
      await p.getByText(/^Guardado en Supabase/).waitFor();
      await p.waitForFunction(()=>!document.querySelector('#guardar-informe').disabled);
      assert(!archivos.has(retirada.ruta));
      conflicto=true;
      await p.click('#guardar-informe');
      await p.getByText(/^El informe ha cambiado en otro dispositivo/).waitFor();
      conflicto=false;
      if(width===1280){
        guardado.version_formato=1;
        const anterior=guardado.contenido.tactica[0].bloques[0];
        delete anterior.imagenes;
        anterior.imagen='data:image/png;base64,'+png.toString('base64');
        await p.click('#abrir-informes');
        await p.locator('#lista-informes .abrir-informe-guardado').click();
        await p.locator('#analisis-0 summary').click();
        assert.match(await galeria.locator('img').getAttribute('src'),/^data:image\/png/);
        const paginas=await p.evaluate(async()=>{
          const {cargarInforme}=await import('./datos.js?v=3');
          const {crearPDF}=await import('./exportacion/pdf.js?v=18');
          const datos=await cargarInforme();
          const lienzo=document.createElement('canvas');
          lienzo.width=300;lienzo.height=120;
          const imagen=lienzo.toDataURL();
          const fases=nombre=>[
            {grupo:'Grupo anterior',bloques:[{titulo:'Texto anterior '+nombre,
              comentarios:Array(27).fill('Línea antes del siguiente grupo.').join('\n')}]},
            {grupo:'Título de fase '+nombre,bloques:[{titulo:'Primer subtítulo '+nombre,
              comentarios:'Explicación '+nombre,imagenes:[{src:imagen,pie:'Pie de primera imagen '+nombre}]}]}
          ];
          datos.tactica=fases('análisis');
          datos.propuesta=fases('propuesta');
          datos.planGeneral=[];
          const original=window.jspdf.jsPDF;
          const textos={};
          window.jspdf.jsPDF=function(...args){
            const pdf=new original(...args);
            const escribir=pdf.text.bind(pdf);
            pdf.text=(s,...opciones)=>{
              textos[s]=pdf.internal.getCurrentPageInfo().pageNumber;
              return escribir(s,...opciones);
            };
            return pdf;
          };
          try { await crearPDF(datos,['analisis','propuesta']); }
          finally { window.jspdf.jsPDF=original; }
          return textos;
        });
        for(const capitulo of ['análisis','propuesta']){
          const pagina=paginas['Título de fase '+capitulo];
          assert(pagina>paginas['Texto anterior '+capitulo]);
          assert.equal(paginas['Primer subtítulo '+capitulo],pagina);
          assert.equal(paginas['Explicación '+capitulo],pagina);
          assert.equal(paginas['Pie de primera imagen '+capitulo],pagina);
        }
        await p.click('#abrir-informes');
        const borrar=p.getByRole('button',{name:/Eliminar informe · /});
        p.once('dialog',d=>d.dismiss());
        await borrar.click();
        assert.equal(guardado.version_formato,1);
        const id=guardado.id;
        const deOtroInforme='otro/autor/imagen.webp';
        archivos.set(deOtroInforme,png);
        falloLimpieza=true;
        p.once('dialog',d=>d.accept());
        await borrar.click();
        await p.getByText(/^Borrado pendiente\. Pulsa/).waitFor();
        assert.equal(guardado.version_formato,3);
        assert([...archivos.keys()].some(ruta=>ruta.startsWith(id+'/')));
        assert(await p.locator('#guardar-informe').isDisabled());
        await p.reload();
        await p.click('#abrir-informes');
        falloLimpieza=false;
        await p.getByRole('button',{name:/Reintentar borrado · /}).click();
        await p.getByText('Informe eliminado junto con sus imágenes adjuntas.').waitFor();
        assert.equal(guardado,null);
        assert(archivos.has(deOtroInforme));
      }
      guardado=null;
      await p.goto(base+'acceso.html?v=2');
      await p.locator('.partido-editor .pitch').first().waitFor();
      await p.click('#salir');
      await p.waitForSelector('#login');
      await p.reload();
      await p.waitForSelector('#login');
      rol = 'usuario';
    }
    await p.goto(base+'acceso.html?diagnostico');
    await login();
    await p.getByText('Consultas completadas.',{exact:false}).waitFor();
    await p.click('#salir');
    await p.waitForSelector('#login');
    await p.goto(base+'acceso.html?v=2');
    activo=false;
    const previas = lecturas;
    await login();
    await p.getByText('Necesitas un perfil activo.',{exact:false}).waitFor();
    assert.equal(previas,lecturas);
    assert.equal(lecturas,2);
    console.log('OK: sesiones, selector, orden de partidos, capítulos, vista previa y edición a 1280, 795 y 360 px');
  } finally {await b.close();}
})();
