// Registro dos cenários.
import { buildFields } from './fields.js';
import { buildFactory } from './factory.js';
import { buildTower } from './tower.js';
import { buildRace } from './race.js';
import { buildBeach } from './beach.js';
import { buildValley } from './valley.js';
import { buildQuarry } from './quarry.js';
import { buildGym } from './gym.js';
import { buildPlant } from './plant.js';
import { buildNeon } from './neon.js';
import { buildCanyon } from './canyon.js';
import { buildDrift } from './drift.js';
import { buildPark } from './park.js';
import { buildCastle } from './castle.js';
import { buildDino } from './dino.js';
import { buildMoon } from './moon.js';

export const SCENES = [
  { id: 'park', isNew: true, name: 'Parque de Diversões', desc: 'Persiga a montanha-russa pelos loops! E mais: roda-gigante, torre de queda, barco viking, carrossel e um circo com argola de fogo. À noite, tudo acende e tem fogos.', tag: 'Perseguição · parque', sky: 'partlyCloudy', seed: 211, build: buildPark },
  { id: 'castle', isNew: true, name: 'Castelo do Dragão', desc: 'Um dragão voa em volta do castelo e cospe fogo: siga-o! Mergulhe na torre de 70 m até o tesouro, atravesse o salão nobre, passe sob a ponte e pelo aqueduto.', tag: 'Perseguição · medieval', sky: 'cloudy', seed: 223, build: buildCastle },
  { id: 'dino', isNew: true, name: 'Ilha dos Dinossauros', desc: 'Um T-Rex corre atrás de um jipe: entre na perseguição! Mergulhe na cratera do vulcão e saia pelo túnel de lava, passe por baixo dos braquiossauros e atravesse a pirâmide.', tag: 'Perseguição · selva', sky: 'partlyCloudy', seed: 241, build: buildDino },
  { id: 'moon', isNew: true, name: 'Base Lunar', desc: 'Gravidade 1/6: o drone flutua e cai devagar. Persiga o disco voador, atravesse os tubos e a cúpula-jardim, veja o foguete decolar e os rovers saltarem nas crateras.', tag: 'Perseguição · espaço', sky: 'space', gravity: 1 / 6.05, noWeather: true, seed: 257, build: buildMoon },
  { id: 'fields', name: 'Campos e Árvores', desc: 'Fazenda com celeiro vazado, vacas, floresta de pinheiros, fios de alta tensão e um lago. Um carro de rali levanta poeira na estrada de terra: siga-o!', tag: 'Freestyle · aberto', sky: 'partlyCloudy', seed: 11, build: buildFields },
  { id: 'factory', dive: [18, 32, 46], name: 'Fábrica Abandonada', desc: 'Galpão de tijolos com janelas quebradas e telhado furado, mezanino, contêineres, tanques e uma chaminé oca de 50 m: mergulhe por dentro e saia pela porta.', tag: 'Bando · técnico', sky: 'overcast', seed: 23, ambient: 1.35, build: buildFactory },
  { id: 'tower', name: 'Prédio Inacabado', desc: 'Esqueleto de concreto de 12 andares, andaime, guindaste de 56 m girando, trânsito nas ruas e um helicóptero para perseguir. Feito para dives.', tag: 'Dive · urbano', sky: 'sunset', seed: 37, build: buildTower },
  { id: 'race', laps: [60, 42, 32], name: 'Pista de Corrida', desc: 'Circuito com 10 portões (um elevado e um dive gate), cronômetro, melhor volta salva, arquibancadas e um drone rival no ritmo do seu recorde.', tag: 'Corrida · cronometrado', sky: 'cloudy', seed: 53, build: buildRace },
  { id: 'beach', name: 'Praia', desc: 'Um carro faz drift na areia com plateia em volta! E mais: píer de madeira para voar entre os pilares, farol num rochedo, jet skis, lancha com banana boat e coqueiros.', tag: 'Freestyle · litoral', sky: 'noon', seed: 61, build: buildBeach },
  { id: 'valley', name: 'Vale nas Montanhas', desc: 'Montanhas de até 400 m (plataforma com repetidora de vídeo no pico, para dives longos), cachoeira caindo num lago, ponte alta com carros e uma lancha no rio para perseguir.', tag: 'Mountain surfing · natureza', sky: 'ridge', seed: 71, build: buildValley },
  { id: 'quarry', name: 'Pedreira', desc: 'Cava em bancadas com lago no fundo, duas torres de resfriamento ocas de 90 m (entre por baixo e saia pelo topo), caminhões rodando, escavadeira e detonações.', tag: 'Bando · industrial', sky: 'quarry', seed: 83, build: buildQuarry },
  { id: 'plant', name: 'Usina Abandonada', desc: 'Termelétrica desativada com duas chaminés ocas de 85 e 100 m, torre de escada de 20 andares com poço aberto para ladder dive, galeria da esteira para voar por dentro e salão das turbinas.', tag: 'Bando · dives', sky: 'sunset', seed: 109, build: buildPlant },
  { id: 'neon', name: 'Cidade Neon', desc: 'Metrópole à noite: arranha-céus acesos, letreiros, monotrilho, roda-gigante, passarelas entre torres e um prédio oco de 86 m para mergulhar. Persiga o aerotáxi!', tag: 'Freestyle · noturno', sky: 'night', shadows: false, seed: 131, build: buildNeon },
  { id: 'canyon', name: 'Cânion', desc: 'Desfiladeiro de rocha vermelha com arcos naturais, agulhas de pedra e rio no fundo. Um trem a vapor cruza duas pontes de madeira: siga-o e atravesse os vagões abertos.', tag: 'Freestyle · perseguição', sky: 'partlyCloudy', seed: 149, build: buildCanyon },
  { id: 'drift', name: 'Pista de Drift', desc: 'Autódromo com três carros de drift em fila, fumaça, arquibancadas cheias, boxes e uma passarela. Cole na traseira deles para somar pontos.', tag: 'Perseguição · autódromo', sky: 'noon', seed: 163, build: buildDrift },
  { id: 'gym', laps: [50, 34, 25], name: 'Ginásio Indoor', desc: 'Quadra coberta com pista de tiny whoop cronometrada, arquibancada, cordas e cestas de basquete — passe pelo aro!', tag: 'Whoop · indoor', sky: 'gym', seed: 97, indoor: true, fog: false, suggestDrone: 'whoop', suggestLabel: 'Tiny Whoop', build: buildGym },
];
