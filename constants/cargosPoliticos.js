// Cargos políticos válidos — espelha ENUM cargo_politico no PostgreSQL
const CARGOS_POLITICOS = [
  'governador',
  'senador',
  'deputado_federal',
  'deputado_estadual',
  'prefeito',
  'vereador',
];

const ROTULOS_CARGO = {
  governador: 'Governador',
  senador: 'Senador',
  deputado_federal: 'Deputado Federal',
  deputado_estadual: 'Deputado Estadual',
  prefeito: 'Prefeito',
  vereador: 'Vereador',
};

const ESCOPO_CARGO = {
  governador: 'estadual',
  senador: 'estadual',
  deputado_federal: 'federal',
  deputado_estadual: 'regional',
  prefeito: 'municipal',
  vereador: 'municipal',
};

function cargoValido(cargo) {
  return CARGOS_POLITICOS.includes(cargo);
}

function rotuloCargo(cargo) {
  return ROTULOS_CARGO[cargo] || cargo;
}

module.exports = {
  CARGOS_POLITICOS,
  ROTULOS_CARGO,
  ESCOPO_CARGO,
  cargoValido,
  rotuloCargo,
};
