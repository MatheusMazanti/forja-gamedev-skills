// trecho: cenas
using System.Collections;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

public class CenasPlayMode
{
    [UnityTest]
    public IEnumerator CadaCenaDoBuildRodaSemErro()
    {
        int abertas = 0;
        for (int i = 0; i < SceneManager.sceneCountInBuildSettings; i++)
        {
            string cena = SceneUtility.GetScenePathByBuildIndex(i);
            if (cena.Contains("InitTestScene")) continue; // a cena provisória do próprio Test Framework, se ela aparecer na lista
            Debug.Log($"abrindo {cena}"); // se reprovar, a última linha destas diz em qual cena foi
            yield return SceneManager.LoadSceneAsync(i);
            for (int quadro = 0; quadro < 60; quadro++) yield return null; // Awake, Start e os primeiros Updates
            Assert.That(SceneManager.GetActiveScene().GetRootGameObjects(), Is.Not.Empty, $"{cena} abriu vazia");
            abertas++;
        }
        Assert.That(abertas, Is.GreaterThan(0), "a lista de cenas do build está vazia");
        // Erro ou exceção no Console que o teste não esperava também reprova, sem precisar de Assert.
    }
}
// fim: cenas
