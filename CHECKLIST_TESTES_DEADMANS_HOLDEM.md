# Checklist de testes — Dead Man’s Hold’em

Use este arquivo para marcar o que já foi conferido no projeto final.

## Configuração geral

- [ ] A pasta do projeto está com nome final `deadmans_holdem`, sem V4/V5 no nome.
- [ ] O servidor inicia sem erro com `py -m uvicorn main:app --host 0.0.0.0 --port 8001`.
- [ ] A tela inicial abre em `http://127.0.0.1:8001`.
- [ ] O limite da mesa aparece/funciona como **22 jogadores**.
- [ ] A sala ainda exige no mínimo 2 jogadores para iniciar.
- [ ] O link da sala pode ser copiado e aberto por outro jogador.

## Entrada, lobby e nomes

- [ ] O jogador consegue criar sala.
- [ ] O jogador consegue entrar em sala existente pelo código.
- [ ] O jogo não força todo mundo a usar o mesmo nome genérico.
- [ ] O nome do jogador pode ser trocado antes de entrar.
- [ ] Se a regra de bloquear entrada sem nome estiver ativa, entrar sem nome é barrado.
- [ ] Há comentário/placeholder no código para futuramente exigir **nome + máscara PNG**.

## Segurança / token

- [ ] Cada jogador recebe/usa um token secreto.
- [ ] O servidor recusa ação com token inválido.
- [ ] O servidor recusa ação se o `player_id` não bater com a conexão WebSocket registrada.
- [ ] Jogador comum não consegue usar ação de host.
- [ ] Copiar apenas o ID do host não permite iniciar/resetar/configurar a sala.

## Host e controle da sala

- [ ] Só o host consegue iniciar a mesa.
- [ ] Só o host consegue alterar fichas iniciais.
- [ ] Só o host consegue alterar blinds.
- [ ] Só o host consegue resetar lobby.
- [ ] Existe botão/ação para o host fechar a sala completamente.
- [ ] Ao fechar a sala, todos os jogadores voltam para o lobby/tela inicial.
- [ ] O host consegue expulsar jogadores.
- [ ] O host consegue mutar jogadores no chat.

## Fila de espera / espectadores

- [ ] Quem entra depois da partida já começada fica em fila de espera/espectador.
- [ ] Quem morre durante a partida vai para fila de espera/espectador.
- [ ] Aparece no topo algo como `X pessoas visualizando`.
- [ ] Ao clicar na seta, abre a lista de pessoas visualizando.
- [ ] A lista mostra os nomes corretos dos espectadores.
- [ ] Quando a mesa termina e reinicia/próxima rodada começa, a fila entra automaticamente na mesa.
- [ ] O espectador não consegue fazer ações de jogador ativo.

## Saída de jogadores

- [ ] Se o jogador fechar o site ou cair, ele sai da mesa.
- [ ] Se o jogador sair ainda no lobby, ele também sai da sala/jogo.
- [ ] O jogador que saiu não fica semi-transparente na mesa.
- [ ] Aparece aviso no canto superior direito por 5 segundos: `Jogador X saiu`.
- [ ] A transparência/semi-invisível fica só para quem deu fold.
- [ ] Quem deu fold mostra `FOLD` acima do nome.

## Visual da mesa e poluição visual

- [ ] Com muitos jogadores, a mesa continua legível.
- [ ] Com 12 jogadores, os nomes/cartas/fichas não cobrem o centro da mesa.
- [ ] Com 16 jogadores, a mesa continua utilizável.
- [ ] Com 22 jogadores, a mesa ainda fica minimamente jogável/visível.
- [ ] O centro da mesa, pot e cartas comunitárias continuam visíveis.
- [ ] O layout não quebra em tela menor.

## Cartas do jogador / privacidade

- [ ] Existe blur/escurecimento nas próprias cartas para jogar presencialmente sem revelar fácil.
- [ ] O jogador consegue visualizar suas cartas quando quiser.
- [ ] O efeito de privacidade não atrapalha completamente a leitura pelo dono das cartas.
- [ ] A ação de espiar/levantar cartas continua local e não gera log/evento.

## Turno do jogador

- [ ] Quando chega a vez do jogador, aparece `SUA VEZ` bem visível na parte superior.
- [ ] A aba/título do navegador pisca ou alerta quando é a vez do jogador.
- [ ] O alerta para quando o jogador faz uma ação.
- [ ] Toca som quando chega a vez do jogador.

## Chat

- [ ] O chat tem scroll interno e não quebra a tela.
- [ ] Mensagem grande quebra linha dentro do painel.
- [ ] O chat tem timeout/anti-spam.
- [ ] Jogador mutado não consegue enviar mensagem.
- [ ] O host consegue mutar/desmutar jogador.
- [ ] Toca som quando alguém menciona o jogador com `@nome`.
- [ ] A menção funciona com o nome atual do jogador.

## Feed de ações / notificações

- [ ] Ações aparecem no canto superior direito em estilo killfeed/CS.
- [ ] Fold aparece no feed.
- [ ] Check aparece no feed.
- [ ] Call aparece no feed.
- [ ] Raise aparece no feed.
- [ ] All-in aparece no feed.
- [ ] Saída de jogador aparece no feed.
- [ ] As notificações somem depois de alguns segundos.

## Regras de apostas

- [ ] All-in é bloqueado antes do flop/antes das primeiras 3 cartas comunitárias.
- [ ] All-in libera depois do flop.
- [ ] Raise só aceita valores acima de 5.
- [ ] Raise só aceita valores acima da aposta atual.
- [ ] O servidor também valida essas regras, não apenas o frontend.
- [ ] Se o jogador tentar burlar pelo console/WebSocket, o servidor recusa.

## Vitória / fim de rodada

- [ ] Quando alguém vence, aparece no centro da tela: `Jogador X ganhou`.
- [ ] A mensagem central é grande e visível.
- [ ] A mensagem some depois de alguns segundos.
- [ ] O pot vai para o vencedor correto.
- [ ] O host consegue iniciar a próxima rodada depois do resultado.
- [ ] Ao reiniciar a rodada, espectadores/fila entram se houver vaga.

## Linguagem temática / execução medieval

- [ ] O jogo não usa mais texto genérico como `removido` para eliminação.
- [ ] Eliminação usa frase medieval/macabro, tipo sentença/execução/dívida.
- [ ] O texto combina com o clima Dead Man’s Hold’em.
- [ ] Não há gore explícito desnecessário.

## Assinatura / identidade

- [ ] O footer mostra `aloyadua-Creation`.
- [ ] A assinatura parece feita em sangue/tema macabro.
- [ ] A assinatura não atrapalha botões importantes.

## Teste final com várias pessoas

- [ ] Testar com 2 jogadores.
- [ ] Testar com 4 jogadores.
- [ ] Testar com 8 jogadores.
- [ ] Testar com 12 jogadores.
- [ ] Testar com 16 jogadores.
- [ ] Testar com 22 jogadores.
- [ ] Testar host saindo/fechando aba.
- [ ] Testar jogador comum saindo/fechando aba.
- [ ] Testar jogador entrando no meio da partida.
- [ ] Testar jogador morrendo e indo para fila.
- [ ] Testar próxima rodada com fila entrando.

## Bugs encontrados

- [ ] Bug 1: ________________________________________________
- [ ] Bug 2: ________________________________________________
- [ ] Bug 3: ________________________________________________
- [ ] Bug 4: ________________________________________________
- [ ] Bug 5: ________________________________________________

## Observações

```txt
Escrever aqui o que precisa ajustar depois dos testes.
```
