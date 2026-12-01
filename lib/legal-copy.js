// Policy copy for Terms, Privacy and Refund (EN / ES / PT). Dates and plan
// numbers are passed in so they stay consistent with config.js.

const UPDATED = {
  en: 'November 26, 2026',
  es: '26 de noviembre de 2026',
  pt: '26 de novembro de 2026',
};

export function updatedOn(locale) {
  return UPDATED[locale] || UPDATED.en;
}

function packsList(locale, packs, money) {
  const items = packs.map((p) => {
    if (locale === 'es') return `${money(p.priceUsd)} por ${p.minutes} minutos`;
    if (locale === 'pt') return `${money(p.priceUsd)} por ${p.minutes} minutos`;
    return `${money(p.priceUsd)} for ${p.minutes} minutes`;
  });
  if (items.length === 1) return items[0];
  const last = items[items.length - 1];
  const head = items.slice(0, -1).join(', ');
  const and = locale === 'es' ? 'y' : locale === 'pt' ? 'e' : 'and';
  return `${head}, ${and} ${last}`;
}

export function policyMeta(kind, locale, brand) {
  const b = brand;
  const meta = {
    terms: {
      en: { title: `Terms of Service | ${b}`, desc: `Terms of Service for ${b}, an AI subtitle transcription and translation tool. Payments are processed by Dodo Payments.`, h1: 'Terms of Service' },
      es: { title: `Términos del servicio | ${b}`, desc: `Términos del servicio de ${b}, una herramienta de transcripción y traducción de subtítulos con IA. Los pagos los procesa Dodo Payments.`, h1: 'Términos del servicio' },
      pt: { title: `Termos de serviço | ${b}`, desc: `Termos de serviço do ${b}, uma ferramenta de transcrição e tradução de legendas com IA. Os pagamentos são processados pela Dodo Payments.`, h1: 'Termos de serviço' },
    },
    privacy: {
      en: { title: `Privacy Policy | ${b}`, desc: `Privacy Policy for ${b}. How we handle audio, subtitles, technical data and payments.`, h1: 'Privacy Policy' },
      es: { title: `Política de privacidad | ${b}`, desc: `Política de privacidad de ${b}. Cómo tratamos el audio, los subtítulos, los datos técnicos y los pagos.`, h1: 'Política de privacidad' },
      pt: { title: `Política de privacidade | ${b}`, desc: `Política de privacidade do ${b}. Como tratamos o áudio, as legendas, os dados técnicos e os pagamentos.`, h1: 'Política de privacidade' },
    },
    refund: {
      en: { title: `Refund Policy | ${b}`, desc: `Refund policy for ${b}. Refunds within 14 days if minutes were not substantially used, processed by Dodo Payments.`, h1: 'Refund Policy' },
      es: { title: `Política de reembolsos | ${b}`, desc: `Política de reembolsos de ${b}. Reembolso en 14 días si los minutos no se usaron de forma sustancial, procesado por Dodo Payments.`, h1: 'Política de reembolsos' },
      pt: { title: `Política de reembolso | ${b}`, desc: `Política de reembolso do ${b}. Reembolso em 14 dias se os minutos não forem usados de forma substancial, processado pela Dodo Payments.`, h1: 'Política de reembolso' },
    },
    copyright: {
      en: { title: `Copyright complaints | ${b}`, desc: `How to report a copyright concern about material processed through ${b}.`, h1: 'Copyright complaints' },
      es: { title: `Denuncias de derechos de autor | ${b}`, desc: `Cómo denunciar un posible incumplimiento de derechos de autor en material procesado por ${b}.`, h1: 'Denuncias de derechos de autor' },
      pt: { title: `Denúncias de direitos autorais | ${b}`, desc: `Como denunciar um possível uso indevido de direitos autorais em material processado pelo ${b}.`, h1: 'Denúncias de direitos autorais' },
    },
    pricing: {
      en: { title: `Pricing | ${b}`, desc: `${b} pricing: free 2-minute preview, $5 per video, Pro at $19/month for 600 minutes, $180/year, and credit packs that never expire.`, h1: 'Pricing' },
      es: { title: `Precios | ${b}`, desc: `Precios de ${b}: vista previa gratis de 2 minutos, US$5 por video, Pro a US$19 al mes con 600 minutos, US$180 al año y paquetes de créditos que nunca vencen.`, h1: 'Precios' },
      pt: { title: `Preços | ${b}`, desc: `Preços do ${b}: prévia grátis de 2 minutos, US$5 por vídeo, Pro a US$19 por mês com 600 minutos, US$180 por ano e pacotes de créditos que nunca vencem.`, h1: 'Preços' },
    },
  };
  return meta[kind][locale] || meta[kind].en;
}

export function termsHtml(locale, ctx) {
  const { brand, contact, previewMin, previewsPerDay, singlePrice, singleMax, proPrice, proMin, annualPrice, annualMonthly, packs, pricingHref, refundHref, privacyHref, copyrightHref, operatorLine } = ctx;
  const list = packsList(locale, packs, ctx.money);
  if (locale === 'es') return `
<p>${brand} es una herramienta en línea que usa inteligencia artificial para transcribir el habla de videos o audio (incluido un enlace público de YouTube) y para traducir subtítulos. ${operatorLine} Al usar el servicio, aceptas estos términos.</p>
<h2>1. El servicio</h2>
<p>Puedes subir un archivo de video o de audio, o pegar un enlace público de YouTube. Transcribimos el audio y te permitimos editar, traducir y descargar subtítulos (SRT, VTT o TXT).</p>
<p>La <strong>vista previa gratuita</strong> transcribe solo los primeros ${previewMin} minutos de un video o audio, con un máximo de ${previewsPerDay} vista previa al día por conexión (IP) y por cuenta o sesión. No necesitas correo para empezarla; te lo pedimos al descargar. En la vista previa puedes editar y traducir los subtítulos en pantalla y descargar los primeros 60 segundos en SRT o VTT. Las descargas completas (SRT, VTT, TXT) y la exportación del video con subtítulos grabados son parte de los planes de pago. Los límites pueden cambiar.</p>
<p>Opciones de pago (cuando el checkout esté disponible):</p>
<ul>
<li><strong>Video individual:</strong> ${singlePrice} por video de hasta ${singleMax} minutos, con descarga SRT/VTT/TXT y exportación con subtítulos grabados (pago único).</li>
<li><strong>Pro mensual:</strong> ${proPrice} al mes, con hasta ${proMin} minutos de transcripción y traducción por mes.</li>
<li><strong>Pro anual:</strong> ${annualPrice} al año (equivale a ${annualMonthly} al mes), con los mismos ${proMin} minutos por mes.</li>
<li><strong>Paquetes de créditos</strong> (pago único, los minutos nunca vencen): ${list}.</li>
</ul>
<p>Los precios y las cantidades vigentes también están en la <a href="${pricingHref}">página de precios</a>. Solo te cobramos cuando completas una compra.</p>
<h2>2. Pagos y suscripciones</h2>
<p>Los pagos los procesa nuestro reseller y Merchant of Record, <strong>Dodo Payments</strong>, que se encarga de la facturación, los impuestos y las facturas. Nosotros no procesamos ni guardamos el número completo de tu tarjeta.</p>
<p>La suscripción Pro se renueva automáticamente cada mes (o cada año, en el plan anual) hasta que la canceles. Los minutos mensuales no usados no se acumulan para el mes siguiente. Puedes cancelarla en cualquier momento. La cancelación entra en vigor al final del período de facturación en curso; sigues teniendo acceso hasta entonces.</p>
<p>El video individual y los paquetes de créditos son compras únicas y no se renuevan. Los minutos de los paquetes no vencen. La <a href="${refundHref}">política de reembolsos</a> explica cuándo puedes pedir la devolución de una compra.</p>
<h2>3. Uso aceptable y tu contenido</h2>
<p>Debes ser titular de los derechos, o tener permiso para usar, cualquier video, audio o enlace de YouTube que envíes, y debes tener derecho a que ese contenido lo procesen nuestro servicio y nuestros proveedores de IA. Al iniciar el procesamiento, confirmas esa condición.</p>
<p>Conservas los derechos sobre tus archivos y sobre los subtítulos que generes. Nos concedes una licencia limitada para procesar ese contenido solo en la medida necesaria para prestar el servicio.</p>
<p>Si crees que un material procesado a través del servicio vulnera tus derechos, consulta la página de <a href="${copyrightHref}">denuncias de derechos de autor</a>.</p>
<p>No puedes enviar contenido ilegal, contenido que no tengas derecho a compartir, ni material confidencial o especialmente sensible. No puedes abusar del servicio, intentar eludir los límites de uso ni usarlo de forma automatizada que perjudique el servicio u a otros usuarios. Podemos suspender el acceso que incumpla estos términos.</p>
<h2>4. Resultados de la IA</h2>
<p>Los subtítulos y las traducciones se generan de forma automática y pueden contener errores, omisiones o tiempos inexactos. Eres responsable de revisarlos antes de publicarlos o de confiar en ellos. El servicio se ofrece «tal cual», sin garantías de exactitud, disponibilidad o idoneidad para un fin concreto, en la medida en que lo permita la ley.</p>
<h2>5. IA de terceros</h2>
<p>El audio y el texto de los subtítulos los procesa la API de Google Gemini, un servicio de pago de Google. Consulta la <a href="${privacyHref}">política de privacidad</a>.</p>
<h2>6. Limitación de responsabilidad</h2>
<p>En la medida en que lo permita la ley, ${brand} y Ricardo Estefano Rosa no responden por daños indirectos, incidentales o consecuentes, ni por lucro cesante, pérdida de datos o interrupción de la actividad, derivados del uso del servicio o de errores en los subtítulos generados. Nuestra responsabilidad total por una reclamación relacionada con una compra de pago se limita al importe que hayas pagado por el servicio en los 12 meses anteriores a la reclamación. Esta limitación no se aplica cuando la ley no lo permite y no restringe tus derechos de consumo obligatorios (incluidas las garantías legales y el derecho de desistimiento que te correspondan).</p>
<h2>7. Cambios</h2>
<p>Podemos actualizar estos términos. La fecha del inicio indica la versión más reciente. Si sigues usando el servicio después de un cambio, aceptas los términos actualizados. Los cambios relevantes en los planes de pago se anunciarán en el sitio o por correo electrónico cuando tengamos tu dirección.</p>
<h2>8. Ley aplicable y reclamaciones</h2>
<p>Estos términos se rigen por las leyes de Brasil, salvo que las normas obligatorias de protección al consumidor del país donde vives te reconozcan derechos que no se pueden renunciar; en ese caso, esas normas prevalecen. Si la ley te permite presentar una reclamación ante los tribunales de tu lugar de residencia, ese derecho no se modifica. Estos términos no exigen que demandes solo ante un tribunal concreto.</p>
<h2>9. Contacto</h2>
<p>Si tienes preguntas sobre estos términos, escribe a ${contact}.</p>`;

  if (locale === 'pt') return `
<p>${brand} é uma ferramenta online que usa inteligência artificial para transcrever a fala de vídeos ou áudio (incluindo um link público do YouTube) e para traduzir legendas. ${operatorLine} Ao usar o serviço, você concorda com estes termos.</p>
<h2>1. O serviço</h2>
<p>Você pode enviar um arquivo de vídeo ou de áudio, ou colar um link público do YouTube. Transcrevemos o áudio e permitimos que você edite, traduza e baixe as legendas (SRT, VTT ou TXT).</p>
<p>A <strong>prévia grátis</strong> transcreve só os primeiros ${previewMin} minutos de um vídeo ou áudio, com no máximo ${previewsPerDay} prévia por dia por conexão (IP) e por conta ou sessão. Você não precisa de e-mail para começar; pedimos o e-mail na hora de baixar. Na prévia você pode editar e traduzir as legendas na tela e baixar os primeiros 60 segundos em SRT ou VTT. Os downloads completos (SRT, VTT, TXT) e a exportação do vídeo com legenda gravada fazem parte dos planos pagos. Os limites podem mudar.</p>
<p>Opções pagas (quando o checkout estiver disponível):</p>
<ul>
<li><strong>Vídeo avulso:</strong> ${singlePrice} por vídeo de até ${singleMax} minutos, com download SRT/VTT/TXT e exportação com legenda gravada (pagamento único).</li>
<li><strong>Pro mensal:</strong> ${proPrice} por mês, com até ${proMin} minutos de transcrição e tradução por mês.</li>
<li><strong>Pro anual:</strong> ${annualPrice} por ano (equivale a ${annualMonthly} por mês), com os mesmos ${proMin} minutos por mês.</li>
<li><strong>Pacotes de créditos</strong> (pagamento único, os minutos nunca vencem): ${list}.</li>
</ul>
<p>Os preços e as quantidades vigentes também estão na <a href="${pricingHref}">página de preços</a>. Só cobramos quando você conclui uma compra.</p>
<h2>2. Pagamentos e assinaturas</h2>
<p>Os pagamentos são processados pelo nosso reseller e Merchant of Record, a <strong>Dodo Payments</strong>, que cuida da cobrança, dos impostos e das notas/faturas. Nós não processamos nem guardamos o número completo do seu cartão.</p>
<p>A assinatura Pro é renovada automaticamente todo mês (ou todo ano, no plano anual) até você cancelar. Minutos mensais não usados não acumulam para o mês seguinte. Você pode cancelar a qualquer momento. O cancelamento passa a valer no fim do período de cobrança em curso; você mantém o acesso até lá.</p>
<p>O vídeo avulso e os pacotes de créditos são compras únicas e não se renovam. Os minutos dos pacotes não vencem. A <a href="${refundHref}">política de reembolso</a> explica quando você pode pedir a devolução de uma compra.</p>
<h2>3. Uso aceitável e o seu conteúdo</h2>
<p>Você precisa ser titular dos direitos, ou ter permissão para usar, qualquer vídeo, áudio ou link do YouTube que enviar, e precisa ter o direito de fazer com que esse conteúdo seja processado pelo nosso serviço e pelos nossos provedores de IA. Ao iniciar o processamento, você confirma essa condição.</p>
<p>Você permanece com os direitos sobre os seus arquivos e sobre as legendas que gerar. Você nos concede uma licença limitada para processar esse conteúdo apenas na medida necessária para prestar o serviço.</p>
<p>Se você acredita que algum material processado pelo serviço ofende os seus direitos, veja a página de <a href="${copyrightHref}">denúncias de direitos autorais</a>.</p>
<p>Não envie conteúdo ilegal, conteúdo que você não tenha direito de compartilhar, nem material confidencial ou especialmente sensível. Não abuse do serviço, não tente burlar os limites de uso e não o use de forma automatizada que prejudique o serviço ou outras pessoas. Podemos suspender o acesso que violar estes termos.</p>
<h2>4. Resultado da IA</h2>
<p>Legendas e traduções são geradas automaticamente e podem conter erros, omissões ou tempos imprecisos. Você é responsável por revisá-las antes de publicar ou de confiar nelas. O serviço é oferecido "como está", sem garantias de precisão, disponibilidade ou adequação a um fim específico, na medida permitida pela lei.</p>
<h2>5. IA de terceiros</h2>
<p>O áudio e o texto das legendas são processados pela API do Google Gemini, um serviço pago do Google. Veja a <a href="${privacyHref}">política de privacidade</a>.</p>
<h2>6. Limitação de responsabilidade</h2>
<p>Na medida permitida pela lei, o ${brand} e Ricardo Estefano Rosa não respondem por danos indiretos, incidentais ou consequentes, nem por lucros cessantes, perda de dados ou interrupção de atividade, decorrentes do uso do serviço ou de erros nas legendas geradas. Nossa responsabilidade total por uma reclamação relacionada a uma compra paga limita-se ao valor que você pagou pelo serviço nos 12 meses anteriores à reclamação. Essa limitação não se aplica quando a lei não a permite e não restringe os seus direitos obrigatórios de consumidor (incluindo garantias legais e o direito de arrependimento que se apliquem a você).</p>
<h2>7. Alterações</h2>
<p>Podemos atualizar estes termos. A data no início indica a versão mais recente. Se você continuar usando o serviço depois de uma alteração, aceita os termos atualizados. Mudanças relevantes nos planos pagos serão anunciadas no site ou por e-mail quando tivermos o seu endereço.</p>
<h2>8. Lei aplicável e reclamações</h2>
<p>Estes termos são regidos pelas leis do Brasil, salvo quando as regras obrigatórias de proteção ao consumidor do país onde você mora lhe garantirem direitos irrenunciáveis; nesse caso, essas regras prevalecem. Se a lei permitir que você apresente uma reclamação nos tribunais do seu local de residência, esse direito permanece. Estes termos não exigem que você ajuíze a ação apenas em um foro específico.</p>
<h2>9. Contato</h2>
<p>Dúvidas sobre estes termos: ${contact}.</p>`;

  return `
<p>${brand} is a hosted online tool that uses AI to transcribe speech from videos or audio (including a public YouTube link) and to translate subtitles. ${operatorLine} By using the service, you agree to these terms.</p>
<h2>1. The service</h2>
<p>You can upload a video or audio file, or paste a public YouTube link. We transcribe the spoken audio and let you edit, translate and download subtitles (SRT, VTT or TXT).</p>
<p>The <strong>free preview</strong> transcribes only the first ${previewMin} minutes of a video or audio file, limited to ${previewsPerDay} preview per day per connection (IP) and per account or session. You don't need an email to start it; we ask for it when you download. In the preview you can edit and translate subtitles on screen and download the first 60 seconds as SRT or VTT. Full-length downloads (SRT, VTT, TXT) and video export with burned-in captions are part of the paid plans. Limits may change.</p>
<p>Paid options (when checkout is available):</p>
<ul>
<li><strong>Single video:</strong> ${singlePrice} per video up to ${singleMax} minutes, including SRT/VTT/TXT downloads and burned-in export (one-time).</li>
<li><strong>Pro monthly:</strong> ${proPrice} per month, including up to ${proMin} minutes of transcription and translation per month.</li>
<li><strong>Pro annual:</strong> ${annualPrice} per year (${annualMonthly}/month equivalent), with the same ${proMin} minutes per month.</li>
<li><strong>Credit packs</strong> (one-time, minutes never expire): ${list}.</li>
</ul>
<p>Current prices and allowances are also listed on the <a href="${pricingHref}">Pricing</a> page. We only charge you when you complete a purchase.</p>
<h2>2. Payments and subscriptions</h2>
<p>Payments are processed by our reseller and Merchant of Record, <strong>Dodo Payments</strong>, which handles billing, taxes and invoices. We do not process or store your full payment card details.</p>
<p>Pro subscriptions renew automatically every month (or every year on the annual plan) until you cancel. Unused monthly minutes do not roll over. You can cancel at any time. Cancellation takes effect at the end of the current billing period; you keep access until then.</p>
<p>Single videos and credit packs are one-time purchases and do not renew. Credit pack minutes do not expire. Our <a href="${refundHref}">Refund Policy</a> explains when you can request a refund.</p>
<h2>3. Acceptable use and your content</h2>
<p>You must own the rights to, or have permission to use, any video, audio or YouTube link you submit, and you must have the right to have that content processed by our service and by our AI providers. Starting a job confirms that this is the case.</p>
<p>You keep the rights to your files and to the subtitles you generate. You grant us a limited license to process that content only as needed to provide the service.</p>
<p>If you believe material processed through the service infringes your rights, see our <a href="${copyrightHref}">Copyright complaints</a> page.</p>
<p>You may not upload or submit illegal content, content you are not allowed to share, or confidential or highly sensitive material. You may not abuse the service, attempt to bypass usage limits, or use it in an automated way that harms the service or other users. We may suspend access that violates these terms.</p>
<h2>4. AI output</h2>
<p>Subtitles and translations are generated automatically and may contain errors, omissions or inaccurate timings. You are responsible for reviewing them before you publish or rely on them. The service is provided "as is", without warranties of accuracy, availability or fitness for a particular purpose, to the extent permitted by law.</p>
<h2>5. Third-party AI</h2>
<p>Audio and subtitle text are processed by the Google Gemini API, a paid Google service. See our <a href="${privacyHref}">Privacy Policy</a>.</p>
<h2>6. Limitation of liability</h2>
<p>To the extent permitted by law, ${brand} and Ricardo Estefano Rosa are not liable for indirect, incidental or consequential damages, or for lost profits, lost data or business interruption, arising from your use of the service or from errors in generated subtitles. Our total liability for a claim relating to a paid purchase is limited to the amount you paid for the service in the 12 months before the claim. This cap does not apply where the law does not allow it, and it does not limit your mandatory consumer rights (including any statutory guarantee or withdrawal right that applies to you).</p>
<h2>7. Changes</h2>
<p>We may update these terms. The date at the top shows the latest version. Continued use after a change means you accept the updated terms. Material changes to paid plans will be announced on the site or by email when we have your address.</p>
<h2>8. Governing law and claims</h2>
<p>These terms are governed by the laws of Brazil, except that mandatory consumer-protection rules of the country where you live apply where they give you rights that cannot be waived. Where the law allows you to bring a claim in the courts of your place of residence, that right is unchanged. These terms do not require you to sue only in a particular court.</p>
<h2>9. Contact</h2>
<p>Questions about these terms: ${contact}.</p>`;
}

export function privacyHtml(locale, ctx) {
  const { contact, operatorLine } = ctx;
  if (locale === 'es') return `
<h2>Qué procesamos</h2>
<ul>
<li><strong>Audio:</strong> tu navegador extrae la pista de audio de tu archivo; el video en sí no se sube. El audio se mantiene en la memoria del servidor solo mientras se procesa y se descarta inmediatamente después. No lo grabamos en disco ni guardamos copias.</li>
<li><strong>Texto de subtítulos:</strong> se envía para traducir cuando pulsas Traducir; los resultados se mantienen en memoria hasta 30 minutos para que tu navegador pueda recogerlos y luego se eliminan.</li>
<li><strong>Correo electrónico:</strong> puedes empezar la vista previa gratuita sin correo; te lo pedimos al descargar el archivo gratis o al comprar. Guardamos el correo, una sesión anónima de vista previa y un registro de las vistas previas (fecha y una huella cifrada de tu IP) para aplicar el límite diario. Todavía no verificamos el correo ni te enviamos mensajes de marketing.</li>
<li><strong>Datos técnicos:</strong> tu dirección IP se usa para aplicar los límites gratuitos diarios y evitar abusos (se guarda solo como huella cifrada, no en texto claro). Nuestro servidor web guarda registros de acceso habituales (IP, hora, página) por seguridad durante un tiempo limitado.</li>
</ul>
<h2>Google Gemini (proveedor de IA)</h2>
<p>La transcripción y la traducción las realiza la API de Google Gemini, que usamos como servicio de pago (con facturación activa). Le enviamos el audio extraído de tu archivo (o el enlace del video público de YouTube) y el texto de los subtítulos que pides traducir. Según los términos de Google para los servicios de pago de la API de Gemini, Google no usa ese contenido ni las respuestas para mejorar sus productos, y los trata como encargado del tratamiento; los conserva durante un tiempo limitado solo para detectar abusos de su política de uso prohibido y para cumplir obligaciones legales, y puede almacenarlos de forma transitoria en cualquier país donde tenga instalaciones.</p>
<h2>Pagos</h2>
<p>Si haces una compra, los datos de pago los recoge y procesa <strong>Dodo Payments</strong>, nuestro Merchant of Record. Nosotros no recibimos ni guardamos el número completo de tu tarjeta. Dodo Payments puede enviarnos datos limitados de facturación (como tu correo, el plan y el estado del pago) para que podamos prestar el servicio y atender el soporte.</p>
<h2>Cookies</h2>
<p>Usamos una cookie esencial de sesión (<code>sp_s</code>, httpOnly) para recordar tu cuenta de vista previa, y un número reducido de cookies de analítica (consulta la sección siguiente). No usamos cookies de publicidad. El almacenamiento local de tu navegador puede guardar tus preferencias de idioma y de tema.</p>
<h2>Google Analytics 4</h2>
<p>Usamos Google Analytics 4, un servicio de Google LLC, para recopilar estadísticas de uso agregadas (por ejemplo, qué páginas se visitan y cómo se usa la herramienta). Google Analytics puede establecer cookies como <code>_ga</code> y <code>_ga_*</code>. Las direcciones IP se anonimizan y no usamos estos datos para publicidad ni para personalización de anuncios.</p>
<p>Google Analytics solo se carga si aceptas en el aviso de cookies; si lo rechazas o no eliges, no se carga ni se crean esas cookies (usamos el modo de consentimiento de Google, con el almacenamiento de anuncios siempre denegado). Puedes cambiar tu elección en cualquier momento con el enlace «Configurar cookies» del pie de página. También puedes optar por no participar instalando el <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener noreferrer">complemento de inhabilitación de Google Analytics</a> o bloqueando las cookies en la configuración de tu navegador.</p>
<h2>Contacto directo</h2>
<p>Podemos escribir una sola vez a creadores, a un correo profesional que hayan publicado (por ejemplo en un perfil o un sitio web), para presentarles el servicio. Ese mensaje indicará dónde encontramos la dirección. Los correos recogidos para la vista previa o para una compra no se usan para prospección. Si pides que no te contactemos, lo respetamos de inmediato en todos nuestros canales. Conservamos solo un registro mínimo del contacto y de las solicitudes de baja. Los datos de contacto de quienes no se convierten en clientes y llevan 90 días inactivos se eliminan, salvo un registro mínimo de baja para no volver a escribirte.</p>
<h2>Transferencias internacionales</h2>
<p>El servicio lo opera una persona física en Brasil. Nuestros servidores están alojados en Estados Unidos. Algunos proveedores también tratan datos en Estados Unidos y en otros países: en particular Google (API de Gemini y Google Analytics) y Dodo Payments. Tus datos pueden transferirse a países con leyes de protección distintas de las tuyas. Usamos estos proveedores para prestar el servicio, procesar pagos y medir el uso del sitio.</p>
<h2>Tus derechos</h2>
<p>No conservamos tus archivos de video. Según el lugar donde vivas, puedes tener derechos previstos en la LGPD de Brasil y/o en el RGPD de la UE o del Reino Unido, entre ellos el derecho de acceso, rectificación y supresión de tus datos personales, y el de oponerte a determinados tratamientos (incluido el contacto directo). Para ejercerlos, escribe a ${contact}.</p>
<h2>Contacto</h2>
<p>${operatorLine} Para preguntas sobre privacidad, escribe a ${contact}.</p>`;

  if (locale === 'pt') return `
<h2>O que processamos</h2>
<ul>
<li><strong>Áudio:</strong> o seu navegador extrai a faixa de áudio do arquivo; o vídeo em si não é enviado. O áudio fica na memória do servidor só enquanto é processado e é descartado em seguida. Não o gravamos em disco nem guardamos cópias.</li>
<li><strong>Texto das legendas:</strong> é enviado para tradução quando você clica em Traduzir; os resultados ficam na memória por até 30 minutos para o navegador poder buscá-los e depois são apagados.</li>
<li><strong>E-mail:</strong> você pode começar a prévia grátis sem e-mail; pedimos o e-mail ao baixar o arquivo grátis ou ao comprar. Guardamos o e-mail, uma sessão anônima da prévia e um registro das prévias (data e uma impressão cifrada do seu IP) para aplicar o limite diário. Ainda não verificamos o e-mail nem enviamos mensagens de marketing.</li>
<li><strong>Dados técnicos:</strong> o seu endereço IP é usado para aplicar os limites gratuitos diários e evitar abuso (guardado só como impressão cifrada, não em texto puro). O nosso servidor web guarda registros de acesso habituais (IP, horário, página) por segurança, por um tempo limitado.</li>
</ul>
<h2>Google Gemini (provedor de IA)</h2>
<p>A transcrição e a tradução são feitas pela API do Google Gemini, que usamos como serviço pago (com faturamento ativo). Enviamos a ela o áudio extraído do seu arquivo (ou o link do vídeo público do YouTube) e o texto das legendas que você pede para traduzir. Pelos termos do Google para os serviços pagos da API Gemini, o Google não usa esse conteúdo nem as respostas para melhorar seus produtos, e os trata como operador de dados; ele os guarda por um período limitado só para detectar violações da sua política de uso proibido e para cumprir obrigações legais, e pode armazená-los temporariamente em qualquer país onde tenha instalações.</p>
<h2>Pagamentos</h2>
<p>Se você fizer uma compra, as informações de pagamento são coletadas e processadas pela <strong>Dodo Payments</strong>, nosso Merchant of Record. Nós não recebemos nem guardamos o número completo do seu cartão. A Dodo Payments pode nos enviar dados limitados de cobrança (como o seu e-mail, o plano e o status do pagamento) para prestarmos o serviço e o suporte.</p>
<h2>Cookies</h2>
<p>Usamos um cookie essencial de sessão (<code>sp_s</code>, httpOnly) para lembrar a sua conta da prévia, e um número reduzido de cookies de análise (veja a seção seguinte). Não usamos cookies de publicidade. O armazenamento local do seu navegador pode guardar as suas preferências de idioma e de tema.</p>
<h2>Google Analytics 4</h2>
<p>Usamos o Google Analytics 4, um serviço da Google LLC, para coletar estatísticas de uso agregadas (por exemplo, quais páginas são visitadas e como a ferramenta é usada). O Google Analytics pode definir cookies como <code>_ga</code> e <code>_ga_*</code>. Os endereços IP são anonimizados e não usamos esses dados para publicidade nem para personalização de anúncios.</p>
<p>O Google Analytics só é carregado se você aceitar no aviso de cookies; se recusar ou não escolher, ele não é carregado e esses cookies não são criados (usamos o modo de consentimento do Google, com armazenamento para anúncios sempre negado). Você pode mudar sua escolha a qualquer momento pelo link "Configurar cookies" no rodapé. Você também pode recusar a coleta instalando o <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener noreferrer">complemento de desativação do Google Analytics</a> ou bloqueando cookies nas configurações do seu navegador.</p>
<h2>Abordagem direta</h2>
<p>Podemos escrever uma única vez a criadores, em um e-mail profissional que eles tenham publicado (por exemplo num perfil ou num site), para apresentar o serviço. Essa mensagem dirá onde encontramos o endereço. Os e-mails coletados na prévia ou numa compra não são usados para prospecção. Se você pedir para não ser contactado, atendemos esse pedido imediatamente em todos os nossos canais. Guardamos só um registro mínimo do contato e dos pedidos de descadastro. Os dados de contato de quem não se torna cliente e fica 90 dias inativo são apagados, salvo um registro mínimo de descadastro para não voltarmos a escrever.</p>
<h2>Transferências internacionais</h2>
<p>O serviço é operado por uma pessoa física no Brasil. Nossos servidores ficam hospedados nos Estados Unidos. Alguns provedores também tratam dados nos Estados Unidos e em outros países: em especial o Google (API Gemini e Google Analytics) e a Dodo Payments. Os seus dados podem ser transferidos para países com leis de proteção diferentes das suas. Usamos esses provedores para prestar o serviço, processar pagamentos e medir o uso do site.</p>
<h2>Seus direitos</h2>
<p>Não guardamos os seus arquivos de vídeo. Conforme o lugar onde você mora, você pode ter direitos previstos na LGPD brasileira e/ou no RGPD da UE ou do Reino Unido, inclusive o de acessar, corrigir ou excluir os seus dados pessoais e o de se opor a determinados tratamentos (incluindo a abordagem direta). Para exercê-los, escreva para ${contact}.</p>
<h2>Contato</h2>
<p>${operatorLine} Em caso de dúvidas sobre privacidade, escreva para ${contact}.</p>`;

  return `
<h2>What we process</h2>
<ul>
<li><strong>Audio:</strong> your browser extracts the audio track from your file; the video itself is not uploaded. The audio is kept in server memory only while it is processed and is discarded right after. We do not write it to disk or keep copies.</li>
<li><strong>Subtitle text:</strong> sent for translation when you click Translate; results are kept in memory for up to 30 minutes so your browser can fetch them, then deleted.</li>
<li><strong>Email:</strong> you can start the free preview without an email; we ask for it when you download the free file or buy. We store the email, an anonymous preview session and a log of previews (date and a keyed hash of your IP) to enforce the daily limit. We do not verify the email yet and do not send marketing emails.</li>
<li><strong>Technical data:</strong> your IP address is used to enforce daily free limits and prevent abuse (stored only as a keyed hash, not in plain text). Our web server keeps standard access logs (IP, time, page) for security for a limited time.</li>
</ul>
<h2>Google Gemini (AI provider)</h2>
<p>Transcription and translation are performed by the Google Gemini API, which we use as a paid service (with active billing). We send it the audio extracted from your file (or the link to a public YouTube video) and the subtitle text you ask us to translate. Under Google's terms for paid Gemini API services, Google does not use that content or the responses to improve its products and processes them as a data processor; Google logs them for a limited period solely to detect violations of its Prohibited Use Policy and for required legal disclosures, and may store them transiently in any country where it has facilities.</p>
<h2>Payments</h2>
<p>If you make a purchase, payment information is collected and processed by <strong>Dodo Payments</strong>, our Merchant of Record. We do not receive or store your full card number. Dodo Payments may send us limited billing details (such as your email, plan and payment status) so we can provide the service and handle support.</p>
<h2>Cookies</h2>
<p>We use one essential session cookie (<code>sp_s</code>, httpOnly) to remember your preview account, and a small number of analytics cookies (see the next section). We do not use advertising cookies. Your browser's local storage may keep your language and theme preferences.</p>
<h2>Google Analytics 4</h2>
<p>We use Google Analytics 4, a service provided by Google LLC, to collect aggregated usage statistics (for example, which pages are visited and how the tool is used). Google Analytics may set cookies such as <code>_ga</code> and <code>_ga_*</code>. IP addresses are anonymized, and we do not use this data for advertising or ads personalization.</p>
<p>Google Analytics loads only if you click Accept in the cookie notice; if you reject or make no choice, it is not loaded and these cookies are not set (we use Google Consent Mode, with advertising storage always denied). You can change your choice at any time with the "Cookie settings" link in the footer. You can also opt out by installing the <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener noreferrer">Google Analytics opt-out browser add-on</a> or by blocking cookies in your browser settings.</p>
<h2>Direct outreach</h2>
<p>We may contact creators once at a business email address they have published (for example on a public profile or website) to tell them about the service. That message will say where we found the address. Emails collected for the free preview or for a purchase are never used for prospecting. If you ask us not to contact you, we honor that request immediately on all of our channels. We keep only a minimal record of the contact and of opt-out requests. We delete contact details of people who do not become customers and who have been inactive for 90 days, except that we may keep a minimal opt-out record so we do not contact you again.</p>
<h2>International transfers</h2>
<p>The service is operated by an individual in Brazil. Our servers are hosted in the United States. Some of our providers also process data in the United States and in other countries, in particular Google (the Gemini API and Google Analytics) and Dodo Payments. Your data may be transferred to countries whose data-protection laws differ from those of your own. We use these providers to operate the service, process payments and measure site usage.</p>
<h2>Your rights</h2>
<p>We do not keep your video files. Depending on where you live, you may have rights under Brazil's LGPD and/or the EU or UK GDPR, including the right to access, correct or delete your personal data, and to object to certain processing (including outreach). To exercise these rights, email ${contact}.</p>
<h2>Contact</h2>
<p>${operatorLine} For privacy questions, contact ${contact}.</p>`;
}

export function refundHtml(locale, ctx) {
  const { contact, operatorLine } = ctx;
  if (locale === 'es') return `
<p>Esta política de reembolsos se aplica a las compras de pago en ${ctx.brand} (videos individuales, suscripciones Pro mensuales y anuales y paquetes de créditos). La vista previa gratuita no tiene coste y no es reembolsable.</p>
<h2>Tus derechos legales prevalecen</h2>
<p>La política comercial de 14 días que sigue es nuestra práctica habitual y no sustituye los derechos de consumo obligatorios que te correspondan. Si esos derechos son más amplios que esta política, aplicamos la ley.</p>
<p>Si eres consumidor en Brasil, tienes un derecho de arrepentimiento de 7 días en las compras a distancia, según el artículo 49 del Código de Defensa del Consumidor. Respetamos ese derecho.</p>
<p>Si eres consumidor en la Unión Europea o en el Espacio Económico Europeo, puedes tener un derecho de desistimiento de 14 días. En el caso de contenidos o servicios digitales, la ley puede permitir que ese derecho termine cuando hayamos empezado a prestar el servicio, pero solo si diste un consentimiento expreso y reconociste que perderías el derecho. Una descarga, por sí sola, no la tratamos como una renuncia automática a ningún derecho legal de desistimiento o reembolso.</p>
<h2>Cuándo reembolsamos (política comercial)</h2>
<p>Con independencia de lo anterior, puedes pedir un reembolso en un plazo de <strong>14 días</strong> desde la compra si:</p>
<ul>
<li>los créditos o minutos de esa compra no se usaron de forma sustancial, o</li>
<li>un fallo técnico de nuestra parte te impidió usar lo que compraste.</li>
</ul>
<p>«Uso sustancial» significa que ya consumiste una parte grande de los minutos o créditos incluidos en esa compra. En nuestra política comercial, una compra de <strong>video individual</strong> se trata en general como usada de forma sustancial cuando ya descargaste sus subtítulos o exportaste el video. Ese criterio comercial, por sí solo, no anula un derecho de desistimiento obligatorio que la ley te reconozca. Si el procesamiento falló por un problema nuestro, te devolvemos el importe. Los minutos de los <strong>paquetes de créditos</strong> no vencen, por lo que el reembolso comercial cubre la parte que no se usó de forma sustancial dentro de los 14 días.</p>
<p>Si se hizo un cargo por error (por ejemplo, un cargo duplicado), escríbenos y te ayudaremos a corregirlo.</p>
<h2>Suscripciones</h2>
<p>Cancelar una suscripción Pro (mensual o anual) detiene las renovaciones futuras. No reembolsa automáticamente el período en curso. Sigues teniendo acceso hasta el final del período que ya pagaste. Aun así podemos reembolsar el período en curso si lo pides dentro de 14 días y los minutos no se usaron de forma sustancial, o si un fallo técnico de nuestra parte impidió el uso.</p>
<h2>Cómo se pagan los reembolsos</h2>
<p>Los reembolsos los procesa <strong>Dodo Payments</strong>, nuestro Merchant of Record, al método de pago original. El plazo depende de Dodo Payments y de tu entidad de pago.</p>
<h2>Cómo pedir un reembolso</h2>
<p>Escribe a ${contact} con el correo usado para pagar, la fecha de la compra y una breve descripción del problema. Responderemos lo antes posible.</p>
<p>${operatorLine}</p>`;

  if (locale === 'pt') return `
<p>Esta política de reembolso se aplica às compras pagas no ${ctx.brand} (vídeos avulsos, assinaturas Pro mensais e anuais e pacotes de créditos). A prévia grátis não tem custo e não é reembolsável.</p>
<h2>Os seus direitos legais prevalecem</h2>
<p>A política comercial de 14 dias abaixo é a nossa prática habitual e não substitui os direitos obrigatórios de consumidor que se apliquem a você. Se esses direitos forem mais amplos do que esta política, seguimos a lei.</p>
<p>Se você é consumidor no Brasil, tem o direito de arrependimento de 7 dias nas compras feitas fora do estabelecimento comercial, nos termos do artigo 49 do Código de Defesa do Consumidor. Nós respeitamos esse direito.</p>
<p>Se você é consumidor na União Europeia ou no Espaço Econômico Europeu, pode ter um direito de desistência de 14 dias. No caso de conteúdo ou serviços digitais, a lei pode permitir que esse direito termine quando tivermos começado a prestar o serviço, mas só se você tiver dado consentimento expresso e reconhecido que perderia o direito. Um download, por si só, não é tratado por nós como uma renúncia automática a qualquer direito legal de desistência ou reembolso.</p>
<h2>Quando reembolsamos (política comercial)</h2>
<p>Sem prejuízo do que está acima, você pode pedir um reembolso em até <strong>14 dias</strong> após a compra se:</p>
<ul>
<li>os créditos ou minutos dessa compra não foram usados de forma substancial, ou</li>
<li>uma falha técnica nossa impediu que você usasse o que comprou.</li>
</ul>
<p>"Uso substancial" significa que você já consumiu uma parte grande dos minutos ou créditos incluídos nessa compra. Na nossa política comercial, uma compra de <strong>vídeo avulso</strong> em geral é tratada como usada de forma substancial quando você já baixou as legendas ou exportou o vídeo. Esse critério comercial, por si só, não retira um direito de arrependimento obrigatório que a lei lhe garanta. Se o processamento falhar por um problema nosso, devolvemos o valor. Os minutos dos <strong>pacotes de créditos</strong> não vencem, então o reembolso comercial cobre compras não usadas de forma substancial dentro dos 14 dias.</p>
<p>Se houver uma cobrança por engano (por exemplo, uma cobrança em duplicidade), escreva para nós e vamos ajudar a corrigir.</p>
<h2>Assinaturas</h2>
<p>Cancelar uma assinatura Pro (mensal ou anual) interrompe as renovações futuras. Isso não reembolsa automaticamente o período em curso. Você mantém o acesso até o fim do período que já pagou. Ainda assim, podemos reembolsar o período em curso se você pedir em até 14 dias e os minutos não tiverem sido usados de forma substancial, ou se uma falha técnica nossa tiver impedido o uso.</p>
<h2>Como os reembolsos são pagos</h2>
<p>Os reembolsos são processados pela <strong>Dodo Payments</strong>, nosso Merchant of Record, no mesmo meio de pagamento da compra. O prazo depende da Dodo Payments e do seu provedor de pagamento.</p>
<h2>Como pedir um reembolso</h2>
<p>Escreva para ${contact} com o e-mail usado no pagamento, a data da compra e uma breve descrição do problema. Responderemos o mais rápido possível.</p>
<p>${operatorLine}</p>`;

  return `
<p>This refund policy applies to paid purchases on ${ctx.brand} (single videos, monthly and annual Pro subscriptions, and credit packs). The free preview is free of charge and is not refundable.</p>
<h2>Mandatory consumer rights come first</h2>
<p>The 14-day commercial policy below is our usual practice. It does not replace any mandatory consumer rights that apply to you. If those rights are broader than this policy, we follow the law.</p>
<p>If you are a consumer in Brazil, you have a 7-day right of withdrawal for distance purchases under article 49 of the Brazilian Consumer Defense Code (Código de Defesa do Consumidor). We honor that right.</p>
<p>If you are a consumer in the European Union or the European Economic Area, you may have a 14-day right of withdrawal. For digital content or digital services, the law may allow that right to end once we have started providing the service, but only if you gave express consent and acknowledged that you would lose the right. We do not treat a download, by itself, as an automatic waiver of any legal withdrawal or refund right.</p>
<h2>When we refund (commercial policy)</h2>
<p>Separately from the rights above, you can request a refund within <strong>14 days</strong> of a purchase if:</p>
<ul>
<li>the credits or minutes from that purchase were not substantially used, or</li>
<li>a technical failure on our side prevented you from using what you bought.</li>
</ul>
<p>"Substantially used" means you have already consumed a large part of the minutes or credits included in that purchase. Under our commercial policy, a <strong>single video</strong> purchase is generally treated as substantially used once you have downloaded its subtitles or exported the video. That commercial standard, by itself, does not take away a mandatory withdrawal right that the law gives you. If processing failed because of a problem on our side, we refund it. <strong>Credit pack</strong> minutes never expire, so the commercial refund covers packs that were not substantially used within the 14 days.</p>
<p>If a charge was made in error (for example a duplicate charge), contact us and we will help correct it.</p>
<h2>Subscriptions</h2>
<p>Cancelling a Pro subscription (monthly or annual) stops future renewals. It does not automatically refund the current period. You keep access until the end of the period you already paid for. A refund of the current period may still be given if you request it within 14 days and the minutes were not substantially used, or if a technical failure on our side prevented use.</p>
<h2>How refunds are paid</h2>
<p>Refunds are processed through <strong>Dodo Payments</strong>, our Merchant of Record, to the original payment method. Timing depends on Dodo Payments and your payment provider.</p>
<h2>How to request a refund</h2>
<p>Email ${contact} with the email used to pay, the date of the purchase, and a short description of the issue. We will reply as soon as we can.</p>
<p>${operatorLine}</p>`;
}


export function copyrightHtml(locale, ctx) {
  const { brand, contact, operatorLine } = ctx;
  if (locale === 'es') return `
<p>Respetamos los derechos de autor y otros derechos de propiedad intelectual. Si crees que un material procesado a través de ${brand} vulnera tus derechos, escríbenos.</p>
<h2>Cómo enviar una denuncia</h2>
<p>Escribe a ${contact} e incluye:</p>
<ul>
<li>tu nombre y cómo podemos contactarte;</li>
<li>una descripción de la obra de la que eres titular o representante, y una declaración de que eres el titular de los derechos o estás autorizado a actuar en su nombre;</li>
<li>la URL de la página o un identificador de procesamiento, si lo tienes, y cualquier otro dato que nos ayude a localizar el material;</li>
<li>una breve explicación de por qué consideras que hay una infracción.</li>
</ul>
<h2>Qué haremos</h2>
<p>Revisaremos la denuncia y responderemos. Si todavía controlamos el material (por ejemplo, si sigue en memoria temporal o es accesible a través de nuestro servicio), dejaremos de dar acceso a él. No conservamos los archivos de video subidos después del procesamiento, y el audio se mantiene en memoria solo mientras corre el trabajo, así que es posible que ya no tengamos una copia cuando nos llegue tu mensaje.</p>
<p>Esta página describe un procedimiento sencillo de denuncia. No somos un agente registrado de puerto seguro (safe harbor) de la DMCA, y este procedimiento no constituye una declaración de registro de ese tipo.</p>
<p>${operatorLine}</p>`;

  if (locale === 'pt') return `
<p>Respeitamos os direitos autorais e outros direitos de propriedade intelectual. Se você acredita que algum material processado pelo ${brand} ofende os seus direitos, escreva para nós.</p>
<h2>Como enviar uma denúncia</h2>
<p>Escreva para ${contact} e inclua:</p>
<ul>
<li>o seu nome e como podemos falar com você;</li>
<li>uma descrição da obra da qual você é titular ou representante, e uma declaração de que você é o titular dos direitos ou está autorizado a agir em nome dele;</li>
<li>o URL da página ou um identificador de processamento, se você tiver, e qualquer outra informação que nos ajude a localizar o material;</li>
<li>uma breve explicação do motivo pelo qual você considera que há uma infração.</li>
</ul>
<h2>O que faremos</h2>
<p>Vamos analisar a denúncia e responder. Se ainda controlarmos o material (por exemplo, se ele ainda estiver em memória temporária ou acessível pelo nosso serviço), interromperemos o acesso a ele. Não guardamos os arquivos de vídeo enviados depois do processamento, e o áudio fica na memória só enquanto o trabalho roda, então é possível que já não tenhamos uma cópia quando a sua mensagem chegar.</p>
<p>Esta página descreve um procedimento simples de denúncia. Não somos um agente registrado de safe harbor da DMCA, e este procedimento não é uma declaração de registro nesse regime.</p>
<p>${operatorLine}</p>`;

  return `
<p>We respect copyright and other intellectual-property rights. If you believe material processed through ${brand} infringes your rights, please email us.</p>
<h2>How to send a complaint</h2>
<p>Email ${contact} and include:</p>
<ul>
<li>your name and how we can reach you;</li>
<li>a description of the work you own or represent, and a statement that you are the rights holder or are authorized to act for them;</li>
<li>the URL of the page or a processing ID, if you have one, and any other information that helps us find the material;</li>
<li>a short explanation of why you believe there is an infringement.</li>
</ul>
<h2>What we will do</h2>
<p>We will review the complaint and reply. If we still control the material (for example, it is still in temporary memory or otherwise accessible through our service), we will stop access to it. We do not keep uploaded video files after processing, and audio is held in memory only while a job runs, so we may no longer have a copy when your message arrives.</p>
<p>This page describes a simple complaint process. We are not a registered DMCA safe-harbor agent, and this process is not a claim of safe-harbor registration.</p>
<p>${operatorLine}</p>`;
}

export function pricingIntro(locale, ctx) {
  const { previewMin, singlePrice, singleMax, proPrice, proMin, annualPrice, annualMonthly, packs, refundHref, termsHref, contact, operatorLine } = ctx;
  const list = packsList(locale, packs, ctx.money);
  if (locale === 'es') return {
    last: 'Última actualización',
    lead: `Prueba gratis: la vista previa subtitula los primeros ${previewMin} minutos de 1 video al día (sin registro; descarga gratis de los primeros 60 s en SRT/VTT). Un video individual de hasta ${singleMax} minutos cuesta ${singlePrice}. Pro cuesta ${proPrice} al mes o ${annualPrice} al año (${annualMonthly} al mes) e incluye ${proMin} minutos por mes. Los paquetes de créditos son compras únicas que nunca vencen: ${list}.`,
    mor: 'Las compras de pago las procesa Dodo Payments, nuestro Merchant of Record, que se encarga de la facturación, los impuestos y las facturas.',
    packsTitle: 'Paquetes de créditos',
    packsSub: 'Pago único, sin renovación. Los minutos nunca vencen y se suman a tu saldo en cuanto se confirma el pago.',
    colPrice: 'Precio',
    colMinutes: 'Minutos',
    notes: `<p>La suscripción Pro se renueva cada mes (o cada año en el plan anual) y puedes cancelarla en cualquier momento; la cancelación entra en vigor al final del período en curso. Consulta los <a href="${termsHref}">términos del servicio</a> y la <a href="${refundHref}">política de reembolsos</a> (reembolso en 14 días si los minutos no se usaron de forma sustancial, o si un fallo técnico nuestro impidió el uso).</p><p>${operatorLine} Contacto: ${contact}.</p>`,
  };
  if (locale === 'pt') return {
    last: 'Última atualização',
    lead: `Teste grátis: a prévia legenda os primeiros ${previewMin} minutos de 1 vídeo por dia (sem cadastro; download grátis dos primeiros 60 s em SRT/VTT). Um vídeo avulso de até ${singleMax} minutos custa ${singlePrice}. O Pro custa ${proPrice} por mês ou ${annualPrice} por ano (${annualMonthly} por mês) e inclui ${proMin} minutos por mês. Os pacotes de créditos são compras únicas que nunca vencem: ${list}.`,
    mor: 'As compras pagas são processadas pela Dodo Payments, nosso Merchant of Record, que cuida da cobrança, dos impostos e das notas/faturas.',
    packsTitle: 'Pacotes de créditos',
    packsSub: 'Pagamento único, sem renovação. Os minutos nunca vencem e entram no seu saldo assim que o pagamento é confirmado.',
    colPrice: 'Preço',
    colMinutes: 'Minutos',
    notes: `<p>A assinatura Pro renova todo mês (ou todo ano, no plano anual) e você pode cancelar a qualquer momento; o cancelamento vale a partir do fim do período em curso. Veja os <a href="${termsHref}">termos de serviço</a> e a <a href="${refundHref}">política de reembolso</a> (reembolso em 14 dias se os minutos não forem usados de forma substancial, ou se uma falha técnica nossa impedir o uso).</p><p>${operatorLine} Contato: ${contact}.</p>`,
  };
  return {
    last: 'Last updated',
    lead: `Try it free: the preview subtitles the first ${previewMin} minutes of 1 video per day (no sign-up; free SRT/VTT download of the first 60 s). A single video up to ${singleMax} minutes is ${singlePrice}. Pro is ${proPrice} per month or ${annualPrice} per year (${annualMonthly}/month) and includes ${proMin} minutes per month. Credit packs are one-time purchases that never expire: ${list}.`,
    mor: 'Paid purchases are processed by Dodo Payments, our Merchant of Record, which handles billing, taxes and invoices.',
    packsTitle: 'Credit packs',
    packsSub: 'One-time payment, no renewal. Minutes never expire and are added to your balance as soon as the payment is confirmed.',
    colPrice: 'Price',
    colMinutes: 'Minutes',
    notes: `<p>Pro subscriptions renew every month (or every year on the annual plan) and can be cancelled at any time; cancellation takes effect at the end of the current period. See the <a href="${termsHref}">Terms of Service</a> and the <a href="${refundHref}">Refund Policy</a> (refund within 14 days if minutes were not substantially used, or if a technical failure on our side prevented use).</p><p>${operatorLine} Contact: ${contact}.</p>`,
  };
}
