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
    p.on('pageerror', e => console.error(e.message));
    await p.route('https://*.supabase.co/**', route => {
      const path = new URL(route.request().url()).pathname;
      const send = (json,status=200) => route.fulfill({json,status,headers:{'access-control-allow-origin':'*'}});
      if(path.endsWith('/informes')){
        const metodo=route.request().method();
        if(metodo==='POST'||metodo==='PATCH'){
          const datos=route.request().postDataJSON();
          assert(!JSON.stringify(datos).includes('blob:'));
          if(metodo==='PATCH'){
            assert(new URL(route.request().url()).searchParams.has('updated_at'));
            if(conflicto)return send([]);
          }
          guardado={...datos,id:'informe',autor_id:user.id,updated_at:new Date().toISOString()};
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
        return send([{id:'t',nombre:'2026/27',ligas:[{id:'l',nombre:'1ª Asturfútbol',equipos:[{id:'e',nombre:'Equipo de prueba'}]}]}]);
      if(path.endsWith('/plantillas')){
        leerPlantilla++;
        return send(['uno','dos','tres'].map((id,i)=>({
          dorsal:null,posicion_principal:'SC',jugadores:{id,nombre:'Jugador '+id,foto_path:i===2?null:'foto.png'}
        })));
      }
      if(path.endsWith('/foto.png'))return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')});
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
      await p.getByLabel('Equipo que vas a analizar').selectOption('e');
      await p.click('#elegir-rival button');
      await p.getByText(/3 jugadores · 2 fotos/).waitFor();
      const jugador=p.getByLabel('Jugador',{exact:true});
      await jugador.selectOption('uno');
      await p.getByLabel('Puesto',{exact:true}).selectOption('1');
      await jugador.selectOption('dos');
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
      await p.click('#guardar-informe');
      await p.getByText(/^Guardado en Supabase/).waitFor();
      assert.equal(guardado.contenido.plantilla[0].ruta,'foto.png');
      assert.equal(guardado.contenido.partidos[0].campos[0].puestos[1].jugador.id,'dos');
      const consultas=leerPlantilla;
      await p.reload();
      await p.getByRole('button',{name:'Informes guardados',exact:true}).click();
      await p.locator('#lista-informes button').click();
      await p.getByRole('heading',{name:'Informe de rival · Equipo de prueba',exact:true}).waitFor();
      assert.equal(leerPlantilla,consultas);
      assert.equal(await p.locator('.partido-editor .pitch img').count(),2);
      await p.click('#guardar-informe');
      await p.getByText(/^Guardado en Supabase/).waitFor();
      conflicto=true;
      await p.click('#guardar-informe');
      await p.getByText(/^El informe ha cambiado en otro dispositivo/).waitFor();
      conflicto=false;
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
