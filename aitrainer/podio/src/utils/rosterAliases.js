const normalizarNombre = (nombre) => String(nombre || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/\s+/g, " ")
  .trim()
  .toLowerCase();

/** Explicit, reviewed tier exceptions mirrored by both Podio and the App API. */
export function esTier2Forzado(nombre) {
  const n = normalizarNombre(nombre);
  return (
    n.includes("florimelda") ||
    (n.includes("luis") && n.includes("diaz")) ||
    n.includes("fihama") ||
    (n.includes("maria") && n.includes("villegas")) ||
    (n.includes("dennych") && n.includes("pino")) ||
    (n.includes("liliana") && n.includes("castro")) ||
    (n.includes("oscar") && n.includes("flores") && n.includes("henriquez")) ||
    (n.includes("yoscary") && n.includes("mata")) ||
    (n.includes("tayron") && n.includes("alvarez") && n.includes("mata")) ||
    (n.includes("maite") && n.includes("chacon") && (n.includes("lorena") || n.includes("macias"))) ||
    (n.includes("wendy") && n.includes("lovera") && n.includes("hernandez")) ||
    (n.includes("miranda") && n.includes("camacho") && n.includes("ochoa")) ||
    (n.includes("yannelys") && n.includes("yamali") && n.includes("montilla")) ||
    (n.includes("francis") && n.includes("leo") && n.includes("rodriguez"))
  );
}

/** Explicit aliases for confirmed multi-email identities; never infer by name similarity. */
export function getEmailsAdicionales(nombre) {
  const n = normalizarNombre(nombre);
  if (n.includes("tayron") && n.includes("alvarez") && n.includes("mata")) {
    return [
      "alvareztayron99@gmail.com",
      "yoscarymata09@gmail.com",
      "yroscamata9@gmail.com",
      "yroalayos42@gmail.com",
      "matamata1313y@gmail.com",
      "matayoscary9@gmail.com",
      "alanysalvarez2106@gmail.com",
      "bmata0642@gmail.com",
      "tayrongaboalvarez@gmail.com",
    ];
  }
  if (n.includes("florimelda")) {
    return ["florisanchz+sanchez@gmail.com", "florisanchz@gmail.com"];
  }
  if (n.includes("oliver") && n.includes("rojas") && n.includes("perez")) {
    return [
      "oliverrojas1395+javier@gmail.com",
      "tamboressoncaribedecagua@gmail.com",
      "oliverrojas1395@gmail.com",
    ];
  }
  if (n.includes("oscar") && n.includes("flores") && n.includes("henriquez")) {
    return [
      "oscarconfut@hotmail.com",
      "oscarfloreshenriquez9@gmail.com",
      "oscardavidhenriquez@gmail.com",
    ];
  }
  if (n.includes("nicole") && n.includes("rodriguez")) {
    return ["nicole.aroba.2008@gmail.com", "nicole.elisa2125@gmail.com"];
  }
  if (n.includes("yannelys") && n.includes("yamali") && n.includes("montilla")) {
    return ["montillayannelys57+yamali@gmail.com", "montillayannelys57@gmail.com"];
  }
  if (n.includes("francis") && n.includes("leo") && n.includes("rodriguez")) {
    return ["stefanycontrerasal@gmail.com", "francisleor@gmail.com", "francisleor@hotmail.com"];
  }
  if (n.includes("monica") && n.includes("lopez")) {
    return [
      "mnicalopezluis@gmail.com",
      "mnicalopezluis+monica@gmail.com",
      "mnicaluis@gmail.com",
    ];
  }
  return [];
}
