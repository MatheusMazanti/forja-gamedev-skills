// trecho: cenas
using System.Collections;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

public class CenasAbrem
{
    static readonly string[] Cenas = { "Menu", "Nivel1" }; // os nomes que estão na lista de cenas do build

    [UnityTest]
    public IEnumerator CadaCenaRodaSemErro()
    {
        foreach (string cena in Cenas)
        {
            Debug.Log($"abrindo {cena}"); // se reprovar, a última linha destas diz em qual cena foi
            yield return SceneManager.LoadSceneAsync(cena);
            for (int quadro = 0; quadro < 60; quadro++) yield return null; // Awake, Start e os primeiros Updates
        }
        // Não falta Assert: erro ou exceção no Console que o teste não esperava já reprova.
    }
}
// fim: cenas
