# THD v8.3 - Texas Hold’in Death

Versão limpa com favicon e correção do contador de jogadores da sala.

## Rodar no Windows

```powershell
cd "C:\Users\aloya\Downloads\thd"
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Depois abra:

```txt
http://127.0.0.1:8000
```

---

# Texas Hold’in Death

**Texas Hold’in Death** é uma mesa de poker amaldiçoada, onde não se aposta dinheiro.

Nesta mesa, cada jogador coloca três coisas em jogo:

- vida;
- alma;
- sangue.

Ou seja: perder não significa só ser eliminado. Significa ser tomado pela mesa.

## Lore

No fundo de um saloon esquecido pelo mundo existe uma mesa antiga, feita de madeira negra e marcada por cortes, queimaduras e sangue seco. Dizem que ela foi construída com restos de caixões, benzida ao contrário e selada por um pacto que ninguém mais lembra como começou.

Essa mesa ficou conhecida como **Texas Hold’in Death**.

Quem senta nela não joga por fichas comuns.

Cada aposta arranca algo real do jogador.

**Vida**, porque cada rodada perdida enfraquece o corpo.  
**Sangue**, porque toda aposta exige uma prova física, um preço derramado.  
**Alma**, porque no fim da partida, o verdadeiro prêmio nunca foi o dinheiro — e sim quem continua pertencendo a si mesmo.

No começo, tudo parece apenas uma partida de poker.

As cartas são distribuídas.  
Os jogadores blefam.  
As fichas batem na madeira.  
Os olhares se cruzam.

Mas conforme o jogo avança, a mesa começa a cobrar.

Mãos tremem.  
Narizes sangram.  
Veias escurecem.  
Sombras se movem atrás das cadeiras.

Quem perde muito começa a definhar ainda sentado. Quem insiste em continuar vê memórias sumirem, o rosto empalidecer e a própria voz ficar distante, como se já estivesse morrendo antes do fim da mão.

E quando um jogador perde tudo, a mesa toma o restante.

Não sobra só um cadáver.

Às vezes sobra um corpo sem alma.  
Às vezes sobra uma alma presa sem corpo.  
Às vezes não sobra nada além de uma nova mancha de sangue entre as cartas.

O vencedor não sai ileso.

Porque ninguém vence de verdade em **Texas Hold’in Death**.

Quem ganha leva a vida dos outros, o sangue derramado e as almas apostadas — mas junto disso também herda a maldição da mesa.

E cedo ou tarde, vai sentir vontade de jogar de novo.

## Frase de impacto

> “Nesta mesa, não se aposta dinheiro. Aposta-se a vida, a alma e o sangue em troca de fichas.”

## Como rodar

```powershell
py -m uvicorn main:app --host 0.0.0.0 --port 8001
```

Depois abra:

```txt
http://127.0.0.1:8001
```

## v8.4 - Server/contador fix

- Nome limpo do projeto: `thd`.
- Cada aba do navegador agora entra como player único, evitando o bug de dois jogadores virarem uma pessoa só quando a aba é duplicada.
- Contador trocado para `players na mesa` e `conectados`, sem texto de `pessoas na sala`.
- Chat/start mostram aviso se o WebSocket não estiver conectado.
- HTML com cache desativado e assets com versão `thd_server_8_4`, para evitar navegador puxar JS antigo.
