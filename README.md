# Tanki 3D

Jogo 3D de tanques no navegador, inspirado na estética clássica de **Tanki Online**, desenvolvido com **React**, **TypeScript**, **Three.js** e **Tailwind CSS**.

O jogador dirige um tanque em arenas inclinadas e multinível, enfrenta equipes 3 contra 3, captura a bandeira vermelha, coleta suprimentos e pode alternar entre dirigir o tanque e explorar o mapa em câmera livre.

<p align="center">
  <img src="src/assets/concepts/valquiria-mediana.jpg" alt="Tanque Valquíria" width="720" />
</p>

## Destaques

- **3 mapas jogáveis**: Sandbox, Polygon e Silence.
- **Equipes 3x3**: você e dois aliados contra três rivais.
- **3 modelos de tanque implementados**:
  - **Falcão**: leve, 35 km/h.
  - **Valquíria**: mediana, 25 km/h.
  - **Bastião**: pesada, 15 km/h.
- **Carrocerias 3D em GLB** fornecidas via Google Drive, carregadas no jogo com pintura por equipe e modelos procedurais de reserva durante o carregamento.
- **5 torres**: Smoky, Railgun, Gêmeo Rápido, Plasma e Trovão.
- **5 pinturas** para personalizar o tanque.
- **Painel de velocidade** com multiplicadores de velocidade máxima, aceleração e frenagem.
- **Modos de câmera**:
  - Dirigir o tanque com câmera em terceira pessoa.
  - Explorar livremente o mapa 3D.
  - Mira travada por pointer lock, controlando torre e câmera juntas.
- **Suprimentos** de reparo, blindagem, dano dobrado, nitro e Caixa Dourada.
- **Bandeiras CTF**, placar, cristais, minimapa em tempo real e efeitos sonoros sintetizados.
- **Galeria de conceitos** com seis artes de tanques; três modelos já foram implementados no jogo.

## Modelos implementados

| Modelo | Classe | Velocidade máxima | Torre assinatura |
| --- | --- | ---: | --- |
| Falcão | Leve | 35 km/h | Gêmeo Rápido |
| Valquíria | Mediana | 25 km/h | Plasma |
| Bastião | Pesada | 15 km/h | Trovão |

As carrocerias GLB ficam em `src/assets/models/` e são carregadas em tempo de execução. Se algum arquivo não puder ser baixado, o jogo mantém a carroceria procedural de reserva. As carrocerias também alteram tamanho visual, vida, dano, aceleração e raio de colisão. A ré utiliza o mesmo limite de velocidade da frente.

## Mapas

### Sandbox

Arena clássica com platô central elevado, quatro rampas principais, decks laterais de sniper, ruas de asfalto e bases azul e vermelha.

### Polygon

Arena com fosso central, anel superior 360°, quatro rampas e uma ponte metálica que pode ser atravessada por cima ou por baixo.

### Silence

Mapa assimétrico em dois níveis: pátio industrial inferior e fortaleza superior conectada por três rampas.

## Torres

| Torre | Tecla | Características |
| --- | --- | --- |
| Smoky | `1` | Canhão clássico equilibrado. |
| Railgun | `2` | Feixe carregado, perfurante e com forte recuo. |
| Gêmeo Rápido | `3` | Autocanhões duplos de disparo veloz. |
| Plasma | `4` | Disparo energético de médio alcance. |
| Trovão | `5` | Obus pesado de alto dano e grande recuo. |

## Pré-requisitos

- **Node.js 20.12 ou superior**
- **npm 10 ou superior**
- Navegador moderno com suporte a WebGL

O projeto inclui um arquivo `.nvmrc` com a versão principal recomendada do Node.js.

## Como executar localmente

Na raiz do projeto, instale as dependências:

```bash
npm install
```

Inicie o servidor de desenvolvimento:

```bash
npm run dev
```

Depois abra a URL exibida no terminal, normalmente:

```text
http://localhost:5173/
```

## Scripts disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento do Vite. |
| `npm run typecheck` | Executa a verificação de tipos do TypeScript. |
| `npm run build` | Valida os tipos e gera a versão de produção em `dist/`. |
| `npm run preview` | Serve localmente a build de produção. |

O build usa `vite-plugin-singlefile`; ao final, o jogo é publicado principalmente como um único `dist/index.html`, com JavaScript e CSS embutidos.

## Controles

### Modo Dirigir

| Ação | Controle |
| --- | --- |
| Mover e virar | `WASD` ou setas |
| Girar a torre | Mouse ou `Q` / `E` |
| Atirar | `Espaço` ou clique |
| Travar a mira | `T` |
| Soltar a mira travada | `Esc` |
| Girar a câmera | Arrastar o mouse |
| Aproximar/afastar | Roda do mouse |
| Trocar de torre | `1` a `5` |
| Centralizar torre e câmera | `C` |
| Alternar câmera livre | `V` |
| Silenciar/ativar som | `M` |

No celular, o jogo exibe controles touch de direção e botão de tiro.

### Modo Explorar

| Ação | Controle |
| --- | --- |
| Orbitar | Arrastar com o botão esquerdo |
| Deslizar a câmera | Botão direito ou arrastar |
| Zoom | Roda do mouse |
| Navegar | `WASD` ou setas |
| Voltar ao modo tanque | `V` |

## Publicar no GitHub

### 1. Crie o repositório

No GitHub, crie um repositório vazio, sem inicializar README, licença ou `.gitignore` automaticamente.

### 2. Inicialize o Git na pasta do projeto

```bash
git init -b main
git add .
git status
```

Confira se `node_modules/` e `dist/` **não** aparecem como arquivos para commit. Eles já estão listados no `.gitignore`.

### 3. Faça o primeiro commit

```bash
git commit -m "feat: publica Tanki 3D"
```

### 4. Conecte o repositório remoto

Substitua pelos dados do seu repositório:

```bash
git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
git push -u origin main
```

Se preferir SSH:

```bash
git remote add origin git@github.com:SEU-USUARIO/SEU-REPOSITORIO.git
git push -u origin main
```

## GitHub Actions e Pages

O repositório já inclui dois workflows:

- **CI**: executa `npm ci`, verificação de tipos e build a cada push ou pull request.
- **Deploy GitHub Pages**: publica a pasta `dist/` quando há push na branch `main`.

Para ativar o deploy pelo GitHub Pages:

1. Abra **Settings → Pages**.
2. Em **Build and deployment**, escolha **GitHub Actions** como fonte.
3. Faça um push para `main` ou execute manualmente o workflow **Deploy GitHub Pages**.

## Estrutura do projeto

```text
.
├── .github/
│   └── workflows/          # CI e deploy do GitHub Pages
├── src/
│   ├── assets/concepts/    # Imagens dos conceitos de tanques
│   ├── assets/models/      # Carrocerias GLB leve, média e pesada
│   ├── components/         # Painel de velocidade e galeria de conceitos
│   ├── data/               # Dados da galeria de conceitos
│   ├── game/               # Engine, mapas, física, texturas, áudio e modelos
│   ├── App.tsx             # HUD, menus e integração com a engine
│   ├── index.css           # Tailwind CSS e estilos globais
│   └── main.tsx            # Ponto de entrada do React
├── index.html
├── package.json
└── vite.config.ts
```

## Tecnologias

- React 19
- TypeScript 5
- Vite 7
- Three.js
- Tailwind CSS 4
- Lucide React

## Licença

Este projeto está licenciado sob a **MIT License**. Consulte o arquivo [`LICENSE`](LICENSE) para os termos completos.
